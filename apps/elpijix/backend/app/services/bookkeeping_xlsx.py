"""Excel (.xlsx) bookkeeping workbook writer — stdlib only (zipfile + XML).

Workbook sheets:
- ``Ringkasan`` : executive summary, all totals as Excel formulas.
- ``Harian``    : one row per calendar date (income, expense, net, tx count).
- ``Mingguan``  : Monday-Sunday weeks spanning the data range.
- ``Bulanan``   : calendar months spanning the data range.
- ``Detail``    : full ledger rows used by the formulas above.

Every aggregate cell is an Excel formula (SUMIFS / SUM / COUNTIF) so the
workbook recalculates itself in Excel / LibreOffice when rows are edited.
No third-party dependency is required.
"""

from __future__ import annotations

import io
import zipfile
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Iterable
from xml.sax.saxutils import escape

from ..models import Transaction
from .common import local_now, to_local

_EXCEL_EPOCH = date(1899, 12, 30)
_MONTH_LABELS = (
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
)

# Cell styles defined in xl/styles.xml (index into cellXfs).
STYLE_PLAIN = 0
STYLE_HEADER = 1
STYLE_NUMBER = 2
STYLE_TOTAL_LABEL = 3
STYLE_TOTAL_NUMBER = 4
STYLE_DATE = 5
STYLE_TITLE = 6
STYLE_BOLD = 7


def _serial(value: date | datetime) -> int:
    day = value.date() if isinstance(value, datetime) else value
    return (day - _EXCEL_EPOCH).days


def _clean_text(value: Any) -> str:
    text = "" if value is None else str(value)
    # Strip control characters that are invalid in XML 1.0.
    return "".join(ch for ch in text if ch == "\n" or ch == "\t" or ord(ch) >= 0x20)


def _col_letter(index: int) -> str:
    """0-based column index -> Excel column letters (A, B, ..., AA)."""
    letters = ""
    current = index + 1
    while current > 0:
        current, remainder = divmod(current - 1, 26)
        letters = chr(65 + remainder) + letters
    return letters


def _cell_inline(ref: str, text: Any, style: int = STYLE_PLAIN) -> str:
    content = escape(_clean_text(text))
    style_attr = f' s="{style}"' if style else ""
    return f'<c r="{ref}" t="inlineStr"{style_attr}><is><t xml:space="preserve">{content}</t></is></c>'


def _cell_number(ref: str, value: float | int, style: int = STYLE_NUMBER) -> str:
    numeric = round(float(value), 2)
    if numeric == int(numeric):
        rendered = str(int(numeric))
    else:
        rendered = repr(numeric)
    style_attr = f' s="{style}"' if style else ""
    return f'<c r="{ref}"{style_attr}><v>{rendered}</v></c>'


def _cell_formula(ref: str, formula: str, style: int = STYLE_NUMBER) -> str:
    style_attr = f' s="{style}"' if style else ""
    return f'<c r="{ref}"{style_attr}><f>{escape(formula)}</f></c>'


def _row_xml(row_index: int, cells: Iterable[str]) -> str:
    joined = "".join(cells)
    if not joined:
        return ""
    return f'<row r="{row_index}">{joined}</row>'


def _sheet_xml(
    rows: list[str],
    *,
    freeze_header: bool = False,
    widths: list[float] | None = None,
    auto_filter: str | None = None,
) -> str:
    parts = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>']
    parts.append('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">')
    if freeze_header:
        parts.append(
            '<sheetViews><sheetView workbookViewId="0">'
            '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
            '<selection pane="bottomLeft" activeCell="A2" sqref="A2"/>'
            "</sheetView></sheetViews>"
        )
    else:
        parts.append('<sheetViews><sheetView workbookViewId="0"/></sheetViews>')
    parts.append('<sheetFormatPr defaultRowHeight="15"/>')
    if widths:
        cols = "".join(
            f'<col min="{index + 1}" max="{index + 1}" width="{width}" customWidth="1"/>'
            for index, width in enumerate(widths)
        )
        parts.append(f"<cols>{cols}</cols>")
    parts.append("<sheetData>")
    parts.extend(rows)
    parts.append("</sheetData>")
    if auto_filter:
        parts.append(f'<autoFilter ref="{auto_filter}"/>')
    parts.append("</worksheet>")
    return "".join(parts)


def _build_ringkasan(
    *,
    generated_at: datetime,
    period_label: str,
    total_data_rows: int,
    detail_last_row: int,
    daily_data_rows: int,
) -> str:
    last = detail_last_row
    daily_last = max(2, daily_data_rows + 1)
    rows: list[str] = []
    row_index = 0

    def add(cells: list[str]) -> None:
        nonlocal row_index
        row_index += 1
        rows.append(_row_xml(row_index, cells))

    add([_cell_inline("A1", "Pembukuan ELPIJI-X", STYLE_TITLE)])
    add([_cell_inline("A2", "Laporan pemasukan & pengeluaran harian, mingguan, dan bulanan")])
    add([
        _cell_inline("A3", "Dibuat", STYLE_BOLD),
        _cell_inline("B3", generated_at.strftime("%Y-%m-%d %H:%M WIB")),
    ])
    add([
        _cell_inline("A4", "Periode filter", STYLE_BOLD),
        _cell_inline("B4", period_label),
    ])
    add([
        _cell_inline("A5", "Jumlah baris detail", STYLE_BOLD),
        _cell_formula("B5", f"COUNT(Detail!$A$2:$A${last})", STYLE_NUMBER),
    ])
    add([])
    add([
        _cell_inline("A7", "Ringkasan", STYLE_HEADER),
        _cell_inline("B7", "Nilai (IDR)", STYLE_HEADER),
    ])
    add([
        _cell_inline("A8", "Total Pemasukan", STYLE_BOLD),
        _cell_formula(
            "B8",
            f'SUMIFS(Detail!$G$2:$G${last},Detail!$D$2:$D${last},"Pemasukan")',
            STYLE_NUMBER,
        ),
    ])
    add([
        _cell_inline("A9", "Total Pengeluaran", STYLE_BOLD),
        _cell_formula(
            "B9",
            f'SUMIFS(Detail!$G$2:$G${last},Detail!$D$2:$D${last},"Pengeluaran")',
            STYLE_NUMBER,
        ),
    ])
    add([
        _cell_inline("A10", "Kas Bersih", STYLE_BOLD),
        _cell_formula("B10", "B8-B9", STYLE_NUMBER),
    ])
    add([
        _cell_inline("A11", "Jumlah Transaksi", STYLE_BOLD),
        _cell_formula("B11", f"COUNT(Detail!$A$2:$A${last})", STYLE_NUMBER),
    ])
    if daily_data_rows > 0:
        add([
            _cell_inline("A12", "Rata-rata Pemasukan per Hari Aktif", STYLE_BOLD),
            _cell_formula("B12", f'IFERROR(AVERAGEIF(Harian!$B$2:$B${daily_last},">0"),0)', STYLE_NUMBER),
        ])
    else:
        add([
            _cell_inline("A12", "Rata-rata Pemasukan per Hari Aktif", STYLE_BOLD),
            _cell_number("B12", 0, STYLE_NUMBER),
        ])
    add([])
    add([_cell_inline("A14", "Petunjuk", STYLE_BOLD)])
    add([
        _cell_inline(
            "A15",
            "Semua total pada lembar Ringkasan, Harian, Mingguan, dan Bulanan dihitung otomatis oleh Excel "
            "memakai rumus SUMIFS, SUM, dan COUNTIF dari lembar Detail. Tambah atau ubah baris di lembar "
            "Detail, lalu simpan agar seluruh rekap menghitung ulang.",
        )
    ])
    add([
        _cell_inline(
            "A16",
            "Akses API: GET /api/bookkeeping/export.xlsx (alias /api/transactions/export.xlsx) dengan header "
            "X-API-Key berisi BOOKKEEPING_API_KEY server, atau unduhan langsung oleh sesi admin.",
        )
    ])
    add([
        _cell_inline(
            "A17",
            "Filter opsional: date_from=YYYY-MM-DD, date_to=YYYY-MM-DD, type=income|expense. "
            "Kunci API tidak pernah ditulis ke dalam berkas ini.",
        )
    ])
    if total_data_rows == 0:
        add([])
        add([_cell_inline("A19", "Belum ada transaksi pada filter ini; seluruh rekap bernilai 0.", STYLE_BOLD)])
    return _sheet_xml(rows, widths=[34, 22])


def _build_harian(dates: list[date], detail_last_row: int) -> str:
    last = detail_last_row
    rows: list[str] = []
    row_index = 1
    rows.append(
        _row_xml(
            1,
            [
                _cell_inline("A1", "Tanggal", STYLE_HEADER),
                _cell_inline("B1", "Pemasukan", STYLE_HEADER),
                _cell_inline("C1", "Pengeluaran", STYLE_HEADER),
                _cell_inline("D1", "Kas Bersih", STYLE_HEADER),
                _cell_inline("E1", "Jumlah Transaksi", STYLE_HEADER),
            ],
        )
    )
    for day in dates:
        row_index += 1
        r = row_index
        rows.append(
            _row_xml(
                r,
                [
                    _cell_number(f"A{r}", _serial(day), STYLE_DATE),
                    _cell_formula(
                        f"B{r}",
                        f'SUMIFS(Detail!$G$2:$G${last},Detail!$B$2:$B${last},$A{r},Detail!$D$2:$D${last},"Pemasukan")',
                    ),
                    _cell_formula(
                        f"C{r}",
                        f'SUMIFS(Detail!$G$2:$G${last},Detail!$B$2:$B${last},$A{r},Detail!$D$2:$D${last},"Pengeluaran")',
                    ),
                    _cell_formula(f"D{r}", f"B{r}-C{r}"),
                    _cell_formula(f"E{r}", f"COUNTIF(Detail!$B$2:$B${last},$A{r})", STYLE_NUMBER),
                ],
            )
        )
    total_row = row_index + 1
    if dates:
        sums = [
            _cell_formula(f"B{total_row}", f"SUM(B2:B{row_index})", STYLE_TOTAL_NUMBER),
            _cell_formula(f"C{total_row}", f"SUM(C2:C{row_index})", STYLE_TOTAL_NUMBER),
            _cell_formula(f"D{total_row}", f"SUM(D2:D{row_index})", STYLE_TOTAL_NUMBER),
            _cell_formula(f"E{total_row}", f"SUM(E2:E{row_index})", STYLE_TOTAL_NUMBER),
        ]
    else:
        sums = [
            _cell_number(f"B{total_row}", 0, STYLE_TOTAL_NUMBER),
            _cell_number(f"C{total_row}", 0, STYLE_TOTAL_NUMBER),
            _cell_number(f"D{total_row}", 0, STYLE_TOTAL_NUMBER),
            _cell_number(f"E{total_row}", 0, STYLE_TOTAL_NUMBER),
        ]
    rows.append(_row_xml(total_row, [_cell_inline(f"A{total_row}", "TOTAL", STYLE_TOTAL_LABEL), *sums]))
    return _sheet_xml(rows, freeze_header=True, widths=[14, 16, 16, 16, 18])


def _build_mingguan(weeks: list[tuple[date, date]], detail_last_row: int) -> str:
    rows: list[str] = []
    rows.append(
        _row_xml(
            1,
            [
                _cell_inline("A1", "Minggu", STYLE_HEADER),
                _cell_inline("B1", "Tanggal Mulai", STYLE_HEADER),
                _cell_inline("C1", "Tanggal Selesai", STYLE_HEADER),
                _cell_inline("D1", "Pemasukan", STYLE_HEADER),
                _cell_inline("E1", "Pengeluaran", STYLE_HEADER),
                _cell_inline("F1", "Kas Bersih", STYLE_HEADER),
                _cell_inline("G1", "Jumlah Transaksi", STYLE_HEADER),
            ],
        )
    )
    row_index = 1
    for index, (start, end) in enumerate(weeks, start=1):
        row_index += 1
        r = row_index
        rows.append(
            _row_xml(
                r,
                [
                    _cell_inline(f"A{r}", f"Minggu {index}"),
                    _cell_number(f"B{r}", _serial(start), STYLE_DATE),
                    _cell_number(f"C{r}", _serial(end), STYLE_DATE),
                    _cell_formula(
                        f"D{r}",
                        f'SUMIFS(Harian!$B:$B,Harian!$A:$A,">="&$B{r},Harian!$A:$A,"<="&$C{r})',
                    ),
                    _cell_formula(
                        f"E{r}",
                        f'SUMIFS(Harian!$C:$C,Harian!$A:$A,">="&$B{r},Harian!$A:$A,"<="&$C{r})',
                    ),
                    _cell_formula(f"F{r}", f"D{r}-E{r}"),
                    _cell_formula(
                        f"G{r}",
                        f'SUMIFS(Harian!$E:$E,Harian!$A:$A,">="&$B{r},Harian!$A:$A,"<="&$C{r})',
                        STYLE_NUMBER,
                    ),
                ],
            )
        )
    total_row = row_index + 1
    if weeks:
        totals = [
            _cell_formula(f"D{total_row}", f"SUM(D2:D{row_index})", STYLE_TOTAL_NUMBER),
            _cell_formula(f"E{total_row}", f"SUM(E2:E{row_index})", STYLE_TOTAL_NUMBER),
            _cell_formula(f"F{total_row}", f"SUM(F2:F{row_index})", STYLE_TOTAL_NUMBER),
            _cell_formula(f"G{total_row}", f"SUM(G2:G{row_index})", STYLE_TOTAL_NUMBER),
        ]
    else:
        totals = [
            _cell_number(f"D{total_row}", 0, STYLE_TOTAL_NUMBER),
            _cell_number(f"E{total_row}", 0, STYLE_TOTAL_NUMBER),
            _cell_number(f"F{total_row}", 0, STYLE_TOTAL_NUMBER),
            _cell_number(f"G{total_row}", 0, STYLE_TOTAL_NUMBER),
        ]
    rows.append(
        _row_xml(
            total_row,
            [
                _cell_inline(f"A{total_row}", "TOTAL", STYLE_TOTAL_LABEL),
                _cell_inline(f"B{total_row}", "", STYLE_TOTAL_LABEL),
                _cell_inline(f"C{total_row}", "", STYLE_TOTAL_LABEL),
                *totals,
            ],
        )
    )
    return _sheet_xml(rows, freeze_header=True, widths=[12, 14, 15, 16, 16, 16, 18])


def _build_bulanan(months: list[tuple[int, int]], detail_last_row: int) -> str:
    rows: list[str] = []
    rows.append(
        _row_xml(
            1,
            [
                _cell_inline("A1", "Bulan", STYLE_HEADER),
                _cell_inline("B1", "Nama Bulan", STYLE_HEADER),
                _cell_inline("C1", "Mulai", STYLE_HEADER),
                _cell_inline("D1", "Selesai", STYLE_HEADER),
                _cell_inline("E1", "Pemasukan", STYLE_HEADER),
                _cell_inline("F1", "Pengeluaran", STYLE_HEADER),
                _cell_inline("G1", "Kas Bersih", STYLE_HEADER),
                _cell_inline("H1", "Jumlah Transaksi", STYLE_HEADER),
            ],
        )
    )
    row_index = 1
    for year, month in months:
        row_index += 1
        r = row_index
        start = date(year, month, 1)
        next_month = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
        end = next_month - timedelta(days=1)
        label = f"{_MONTH_LABELS[month - 1]} {year}"
        rows.append(
            _row_xml(
                r,
                [
                    _cell_inline(f"A{r}", f"{year:04d}-{month:02d}"),
                    _cell_inline(f"B{r}", label),
                    _cell_number(f"C{r}", _serial(start), STYLE_DATE),
                    _cell_number(f"D{r}", _serial(end), STYLE_DATE),
                    _cell_formula(
                        f"E{r}",
                        f'SUMIFS(Harian!$B:$B,Harian!$A:$A,">="&$C{r},Harian!$A:$A,"<="&$D{r})',
                    ),
                    _cell_formula(
                        f"F{r}",
                        f'SUMIFS(Harian!$C:$C,Harian!$A:$A,">="&$C{r},Harian!$A:$A,"<="&$D{r})',
                    ),
                    _cell_formula(f"G{r}", f"E{r}-F{r}"),
                    _cell_formula(
                        f"H{r}",
                        f'SUMIFS(Harian!$E:$E,Harian!$A:$A,">="&$C{r},Harian!$A:$A,"<="&$D{r})',
                        STYLE_NUMBER,
                    ),
                ],
            )
        )
    total_row = row_index + 1
    if months:
        totals = [
            _cell_formula(f"E{total_row}", f"SUM(E2:E{row_index})", STYLE_TOTAL_NUMBER),
            _cell_formula(f"F{total_row}", f"SUM(F2:F{row_index})", STYLE_TOTAL_NUMBER),
            _cell_formula(f"G{total_row}", f"SUM(G2:G{row_index})", STYLE_TOTAL_NUMBER),
            _cell_formula(f"H{total_row}", f"SUM(H2:H{row_index})", STYLE_TOTAL_NUMBER),
        ]
    else:
        totals = [
            _cell_number(f"E{total_row}", 0, STYLE_TOTAL_NUMBER),
            _cell_number(f"F{total_row}", 0, STYLE_TOTAL_NUMBER),
            _cell_number(f"G{total_row}", 0, STYLE_TOTAL_NUMBER),
            _cell_number(f"H{total_row}", 0, STYLE_TOTAL_NUMBER),
        ]
    rows.append(
        _row_xml(
            total_row,
            [
                _cell_inline(f"A{total_row}", "TOTAL", STYLE_TOTAL_LABEL),
                _cell_inline(f"B{total_row}", "", STYLE_TOTAL_LABEL),
                _cell_inline(f"C{total_row}", "", STYLE_TOTAL_LABEL),
                _cell_inline(f"D{total_row}", "", STYLE_TOTAL_LABEL),
                *totals,
            ],
        )
    )
    return _sheet_xml(rows, freeze_header=True, widths=[11, 20, 13, 13, 16, 16, 16, 18])


def _build_detail(entries: list[dict[str, Any]]) -> str:
    headers = [
        "ID",
        "Tanggal",
        "Waktu",
        "Jenis",
        "Judul",
        "Kategori",
        "Nominal IDR",
        "Varian Tabung",
        "Jumlah Tabung",
        "Metode Pembayaran",
        "Pelanggan / Vendor",
        "Sumber",
        "Catatan",
        "Pengguna",
    ]
    rows: list[str] = [
        _row_xml(1, [_cell_inline(f"{_col_letter(index)}1", label, STYLE_HEADER) for index, label in enumerate(headers)])
    ]
    for offset, entry in enumerate(entries, start=2):
        cells = [
            _cell_number(f"A{offset}", entry["id"], STYLE_PLAIN),
            _cell_number(f"B{offset}", _serial(entry["date"]), STYLE_DATE),
            _cell_inline(f"C{offset}", entry["time"]),
            _cell_inline(f"D{offset}", entry["kind"]),
            _cell_inline(f"E{offset}", entry["title"], STYLE_BOLD),
            _cell_inline(f"F{offset}", entry["category"]),
            _cell_number(f"G{offset}", entry["amount"], STYLE_NUMBER),
            _cell_inline(f"H{offset}", entry["variant"]),
            _cell_number(f"I{offset}", entry["qty"], STYLE_PLAIN),
            _cell_inline(f"J{offset}", entry["payment_method"]),
            _cell_inline(f"K{offset}", entry["counterparty"]),
            _cell_inline(f"L{offset}", entry["source"]),
            _cell_inline(f"M{offset}", entry["notes"]),
            _cell_inline(f"N{offset}", entry["user_name"]),
        ]
        rows.append(_row_xml(offset, cells))
    last_row = max(1, len(entries) + 1)
    return _sheet_xml(
        rows,
        freeze_header=True,
        widths=[7, 12, 8, 13, 32, 30, 14, 24, 13, 17, 24, 11, 36, 18],
        auto_filter=f"A1:N{last_row}",
    )


_CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet4.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet5.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>"""

_ROOT_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>"""

_WORKBOOK = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>
<sheet name="Ringkasan" sheetId="1" r:id="rId1"/>
<sheet name="Harian" sheetId="2" r:id="rId2"/>
<sheet name="Mingguan" sheetId="3" r:id="rId3"/>
<sheet name="Bulanan" sheetId="4" r:id="rId4"/>
<sheet name="Detail" sheetId="5" r:id="rId5"/>
</sheets>
<calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>"""

_WORKBOOK_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet4.xml"/>
<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet5.xml"/>
<Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>"""

_STYLES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts>
<fonts count="4">
<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="14"/><color rgb="FF0F172A"/><name val="Calibri"/><family val="2"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF16A34A"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left/><right/><top style="thin"><color rgb="FF94A3B8"/></top><bottom/><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="3" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>"""

_CORE_PROPS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>Pembukuan ELPIJI-X</dc:title>
<dc:creator>ELPIJI-X</dc:creator>
<cp:lastModifiedBy>ELPIJI-X</cp:lastModifiedBy>
<dcterms:created xsi:type="dcterms:W3CDTF">{created}</dcterms:created>
<dcterms:modified xsi:type="dcterms:W3CDTF">{created}</dcterms:modified>
</cp:coreProperties>"""

_APP_PROPS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
<Application>ELPIJI-X Bookkeeping</Application>
</Properties>"""


def _entry_from_row(row: Transaction) -> dict[str, Any]:
    local_dt = to_local(row.transaction_date)
    owner = getattr(row, "user", None)
    return {
        "id": int(row.id),
        "date": local_dt.date(),
        "time": local_dt.strftime("%H:%M"),
        "kind": "Pemasukan" if row.type == "income" else "Pengeluaran",
        "title": row.title or "",
        "category": row.category or "",
        "amount": abs(float(row.amount or 0.0)),
        "variant": row.cylinder_variant or "",
        "qty": int(row.cylinder_qty or 0),
        "payment_method": row.payment_method or "",
        "counterparty": row.counterparty_name or "",
        "source": row.source or "",
        "notes": row.notes or "",
        "user_name": (owner.full_name if owner is not None else "") or "",
    }


def _date_span(dates: list[date]) -> list[date]:
    if not dates:
        return []
    start = min(dates)
    end = max(dates)
    total_days = (end - start).days + 1
    if total_days > 3660:
        # Guard against pathological spans (10+ years): keep only dates that
        # actually carry transactions so the workbook stays usable.
        return sorted(set(dates))
    return [start + timedelta(days=offset) for offset in range(total_days)]


def _week_span(dates: list[date]) -> list[tuple[date, date]]:
    if not dates:
        return []
    first = min(dates)
    last = max(dates)
    cursor = first - timedelta(days=first.weekday())
    weeks: list[tuple[date, date]] = []
    while cursor <= last:
        week_end = cursor + timedelta(days=6)
        weeks.append((cursor, min(week_end, last)))
        cursor = cursor + timedelta(days=7)
        if len(weeks) > 600:
            break
    return weeks


def _month_span(dates: list[date]) -> list[tuple[int, int]]:
    if not dates:
        return []
    first = min(dates)
    last = max(dates)
    year, month = first.year, first.month
    months: list[tuple[int, int]] = []
    while (year, month) <= (last.year, last.month) and len(months) < 240:
        months.append((year, month))
        if month == 12:
            year, month = year + 1, 1
        else:
            month += 1
    return months


def _period_label(date_from: date | None, date_to: date | None) -> str:
    if date_from and date_to:
        return f"{date_from.isoformat()} s.d. {date_to.isoformat()}"
    if date_from:
        return f"Sejak {date_from.isoformat()}"
    if date_to:
        return f"Sampai {date_to.isoformat()}"
    return "Semua transaksi"


def build_bookkeeping_workbook(
    rows: Iterable[Transaction],
    *,
    date_from: date | None = None,
    date_to: date | None = None,
    generated_at: datetime | None = None,
) -> bytes:
    """Return an .xlsx workbook (bytes) for the supplied transaction rows."""
    materialized = list(rows)
    entries = [_entry_from_row(row) for row in materialized]
    entries.sort(key=lambda entry: (entry["date"], entry["time"], entry["id"]))
    entry_dates = [entry["date"] for entry in entries]
    dates = _date_span(entry_dates)
    weeks = _week_span(entry_dates)
    months = _month_span(entry_dates)
    detail_last_row = max(2, len(entries) + 1)

    stamp = generated_at or local_now()
    created = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    sheets = [
        _build_ringkasan(
            generated_at=stamp,
            period_label=_period_label(date_from, date_to),
            total_data_rows=len(entries),
            detail_last_row=detail_last_row,
            daily_data_rows=len(dates),
        ),
        _build_harian(dates, detail_last_row),
        _build_mingguan(weeks, detail_last_row),
        _build_bulanan(months, detail_last_row),
        _build_detail(entries),
    ]

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", _CONTENT_TYPES)
        archive.writestr("_rels/.rels", _ROOT_RELS)
        archive.writestr("xl/workbook.xml", _WORKBOOK)
        archive.writestr("xl/_rels/workbook.xml.rels", _WORKBOOK_RELS)
        archive.writestr("xl/styles.xml", _STYLES)
        archive.writestr("docProps/core.xml", _CORE_PROPS.format(created=created))
        archive.writestr("docProps/app.xml", _APP_PROPS)
        for index, sheet in enumerate(sheets, start=1):
            archive.writestr(f"xl/worksheets/sheet{index}.xml", sheet)
    return buffer.getvalue()
