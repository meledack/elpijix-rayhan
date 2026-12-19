from __future__ import annotations

from typing import Any

import pymysql
from pymysql.cursors import DictCursor

from .config import settings


def connection() -> pymysql.connections.Connection:
    return pymysql.connect(
        host=settings.db_host,
        port=settings.db_port,
        user=settings.db_user,
        password=settings.db_password,
        database=settings.db_name,
        charset="utf8mb4",
        cursorclass=DictCursor,
        autocommit=True,
    )


def ping() -> bool:
    with connection() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT 1")
        cursor.fetchone()
    return True


def _fetch_all(sql: str) -> list[dict[str, Any]]:
    with connection() as conn, conn.cursor() as cursor:
        cursor.execute(sql)
        return list(cursor.fetchall())


def load_orders() -> list[dict[str, Any]]:
    """Ambil baris pesanan yang tidak dibatalkan beserta detail produknya."""
    return _fetch_all(
        """
        SELECT
            p.id              AS pesanan_id,
            p.nomor_pesanan,
            p.tanggal,
            p.pelanggan_id,
            p.status,
            p.total,
            p.jenis_pesanan,
            d.produk_id,
            d.jumlah,
            d.harga_satuan,
            d.subtotal,
            pr.nama_produk,
            pr.satuan,
            pr.harga_jual,
            pl.nama           AS nama_pelanggan,
            pl.kode_pelanggan
        FROM pesanan p
        JOIN detail_pesanan d ON d.pesanan_id = p.id
        JOIN produk pr        ON pr.id = d.produk_id
        LEFT JOIN pelanggan pl ON pl.id = p.pelanggan_id
        WHERE p.status <> 'dibatalkan'
        ORDER BY p.tanggal ASC, p.id ASC
        """
    )


def load_customers() -> list[dict[str, Any]]:
    return _fetch_all(
        """
        SELECT
            id, kode_pelanggan, nama, telepon, alamat, tanggal_daftar, status
        FROM pelanggan
        ORDER BY id ASC
        """
    )


def load_products() -> list[dict[str, Any]]:
    return _fetch_all(
        """
        SELECT
            id, kode_produk, nama_produk, satuan, harga_beli, harga_jual,
            stok, stok_minimal, is_aktif
        FROM produk
        WHERE is_aktif = 1
        ORDER BY id ASC
        """
    )
