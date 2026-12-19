import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import type { JSONContent } from "@tiptap/core";
import {
  Bold,
  Code2,
  FileText,
  Heading1,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pin,
  Plus,
  Quote,
  Redo2,
  Search,
  Strikethrough,
  Trash2,
  Undo2,
  WandSparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/Feedback";
import { Toggle } from "@/components/ui/Toggle";
import { useNoteMutations, useNotes } from "@/hooks/queries";
import { extractErrorMessage } from "@/lib/client";
import { cn, relativeTime } from "@/lib/format";
import { hapticSuccess, hapticTap } from "@/lib/native";
import { sfx } from "@/lib/audio";
import { useUiStore } from "@/stores/uiStore";
import type { Note } from "@/lib/types";

function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function ToolbarButton({
  active,
  disabled,
  label,
  onClick,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-lg border text-slate-400 transition-colors",
        active
          ? "border-teal/35 bg-teal/10 text-teal"
          : "border-transparent hover:border-white/8 hover:bg-white/[0.04] hover:text-slate-200",
        disabled && "cursor-not-allowed opacity-30",
      )}
    >
      {children}
    </button>
  );
}

export function NotesPage() {
  const notesQuery = useNotes();
  const { create, update, remove } = useNoteMutations();
  const toast = useUiStore((state) => state.pushToast);

  const notes = notesQuery.data ?? [];
  const [activeId, setActiveId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState("");
  const [pinned, setPinned] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Note | null>(null);
  const loadedRef = useRef<number | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Placeholder.configure({
        placeholder: "Tulis insight belanja, rencana restock LPG, atau catatan meeting...",
      }),
      Link.configure({ openOnClick: false, autolink: true, linkOnPaste: true }),
    ],
    content: "<p></p>",
    editorProps: {
      attributes: {
        class: "tiptap focus:outline-none",
        "aria-label": "Editor catatan",
      },
    },
    onUpdate: () => setDirty(true),
  });

  useEffect(() => {
    if (activeId === null && notes.length > 0) setActiveId(notes[0].id);
  }, [activeId, notes]);

  useEffect(() => {
    const note = notes.find((item) => item.id === activeId);
    if (!note || !editor || loadedRef.current === activeId) return;
    loadedRef.current = activeId;
    editor.commands.setContent(
      (note.content_json ?? note.content_html ?? "<p></p>") as JSONContent | string,
    );
    setTitle(note.title);
    setTags(note.tags ?? "");
    setPinned(note.is_pinned);
    setDirty(false);
  }, [activeId, editor, notes]);

  const persist = useCallback(async () => {
    if (!activeId || !editor) return;
    const payload = {
      title: title.trim() || "Catatan baru",
      content_html: editor.getHTML(),
      content_json: editor.getJSON() as Record<string, unknown>,
      tags: tags.trim() || null,
      is_pinned: pinned,
    };
    await update.mutateAsync({ id: activeId, payload });
    setDirty(false);
  }, [activeId, editor, pinned, tags, title, update]);

  useEffect(() => {
    if (!dirty || !activeId) return;
    const timer = window.setTimeout(() => {
      void persist().catch((failure) => {
        toast({ tone: "error", title: "Gagal menyimpan catatan", description: extractErrorMessage(failure) });
      });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [activeId, dirty, persist, toast]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return notes;
    return notes.filter((note) => {
      const haystack = `${note.title} ${note.tags ?? ""} ${plainText(note.content_html)}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [notes, search]);

  const addNote = async () => {
    try {
      sfx.play("click");
      const created = await create.mutateAsync({
        title: "Catatan baru",
        content_html: "<p></p>",
        content_json: { type: "doc", content: [{ type: "paragraph" }] },
        tags: null,
        is_pinned: false,
      });
      loadedRef.current = null;
      setActiveId(created.id);
      setDirty(false);
      toast({ tone: "success", title: "Catatan dibuat", description: "Mulai menulis di editor." });
      void hapticSuccess();
    } catch (failure) {
      toast({ tone: "error", title: "Gagal membuat catatan", description: extractErrorMessage(failure) });
    }
  };

  const deleteNote = async () => {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync(deleteTarget.id);
      toast({ tone: "success", title: "Catatan dihapus", description: deleteTarget.title });
      setDeleteTarget(null);
      loadedRef.current = null;
      setActiveId(null);
      sfx.play("success");
      void hapticSuccess();
    } catch (failure) {
      toast({ tone: "error", title: "Gagal menghapus", description: extractErrorMessage(failure) });
    }
  };

  const setLink = () => {
    if (!editor) return;
    const previous = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("URL tautan", previous ?? "https://");
    if (url === null) return;
    if (!url.trim()) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };

  const activeNote = notes.find((note) => note.id === activeId) ?? null;
  const wordCount = editor ? plainText(editor.getHTML()).split(/\s+/).filter(Boolean).length : 0;

  if (notesQuery.isError) {
    return <ErrorState message="Catatan tidak dapat dimuat." onRetry={() => void notesQuery.refetch()} />;
  }

  return (
    <div className="space-y-4 pb-2">
      <section className="relative overflow-hidden rounded-2xl border border-white/8 bg-gradient-to-r from-violet/[0.08] via-teal/[0.04] to-transparent p-4 sm:p-5">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-violet/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <WandSparkles className="h-4 w-4 text-violet-300" />
              <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-violet/80">Tiptap journal · rich text</span>
              <Badge tone="violet">{notes.length} catatan</Badge>
              {notes.some((note) => note.is_pinned) ? <Badge tone="teal">{notes.filter((note) => note.is_pinned).length} pinned</Badge> : null}
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Catatan finansial yang bisa kamu format.
            </h2>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-400">
              Tulis rencana restock pangkalan, evaluasi budget, atau insight LISA. Autosave 900 ms, tersimpan ke backend
              dan ikut dalam Supabase cloud backup.
            </p>
          </div>
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => void addNote()} loading={create.isPending}>
            Catatan baru
          </Button>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[0.72fr_1.28fr]">
        <Card padded={false} className="p-3" accent="violet">
          <div className="flex items-center gap-2 rounded-xl border border-white/8 bg-void/40 px-3">
            <Search className="h-3.5 w-3.5 text-slate-500" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari judul, tag, isi..."
              className="h-10 w-full bg-transparent text-xs text-slate-200 placeholder:text-slate-600 outline-none"
              aria-label="Cari catatan"
            />
          </div>
          <div className="mt-2 max-h-[620px] space-y-1.5 overflow-y-auto pr-1">
            {notesQuery.isLoading ? (
              <PageLoader label="Memuat catatan..." />
            ) : filtered.length === 0 ? (
              <EmptyState
                title={search ? "Tidak ada hasil" : "Belum ada catatan"}
                description={search ? "Coba kata kunci lain." : "Buat catatan pertama untuk memulai journal."}
                className="py-10"
              />
            ) : (
              filtered.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => {
                    if (note.id !== activeId) {
                      loadedRef.current = null;
                      setActiveId(note.id);
                      sfx.play("click");
                      void hapticTap();
                    }
                  }}
                  className={cn(
                    "w-full rounded-xl border px-3 py-2.5 text-left transition-colors",
                    note.id === activeId
                      ? "border-violet/30 bg-violet/[0.07]"
                      : "border-transparent hover:border-white/8 hover:bg-white/[0.03]",
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    {note.is_pinned ? <Pin className="h-2.5 w-2.5 shrink-0 text-teal" /> : null}
                    <p className={cn("truncate text-xs font-semibold", note.id === activeId ? "text-white" : "text-slate-300")}>
                      {note.title}
                    </p>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-slate-500">
                    {plainText(note.content_html).slice(0, 110) || "Kosong..."}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">
                      {relativeTime(note.updated_at)}
                    </span>
                    {note.tags ? (
                      <span className="max-w-[45%] truncate rounded-md border border-white/6 px-1.5 py-0.5 font-mono text-[8px] text-slate-500">
                        {note.tags}
                      </span>
                    ) : null}
                  </div>
                </button>
              ))
            )}
          </div>
        </Card>

        <Card padded={false} className="p-0" accent="teal">
          {editor ? (
            <>
              <div className="border-b border-white/6 p-4">
                <input
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setDirty(true);
                  }}
                  placeholder="Judul catatan"
                  className="w-full bg-transparent font-display text-xl font-bold text-white placeholder:text-slate-600 outline-none"
                  aria-label="Judul catatan"
                />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    value={tags}
                    onChange={(event) => {
                      setTags(event.target.value);
                      setDirty(true);
                    }}
                    placeholder="tag: pangkalan, budget"
                    className="h-8 flex-1 rounded-lg border border-white/8 bg-void/40 px-2.5 font-mono text-[10px] text-slate-300 placeholder:text-slate-600 outline-none focus:border-teal/30"
                    aria-label="Tag catatan"
                  />
                  <div className="flex items-center gap-1.5">
                    <Toggle
                      checked={pinned}
                      onChange={(value) => {
                        setPinned(value);
                        setDirty(true);
                        sfx.play("toggle");
                      }}
                      label="Pin catatan"
                    />
                    <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">pin</span>
                  </div>
                  <span
                    className={cn(
                      "rounded-md border px-2 py-1 font-mono text-[8px] uppercase tracking-[0.1em]",
                      dirty ? "border-amber/25 text-amber" : "border-emerald/20 text-emerald",
                    )}
                  >
                    {dirty ? "menyimpan..." : "tersimpan"}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-0.5 border-b border-white/6 px-3 py-2">
                <ToolbarButton label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
                  <Bold className="h-3.5 w-3.5" />
                </ToolbarButton>
                <ToolbarButton label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
                  <Italic className="h-3.5 w-3.5" />
                </ToolbarButton>
                <ToolbarButton label="Strikethrough" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}>
                  <Strikethrough className="h-3.5 w-3.5" />
                </ToolbarButton>
                <span className="mx-1 h-5 w-px bg-white/8" />
                <ToolbarButton label="Heading 1" active={editor.isActive("heading", { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
                  <Heading1 className="h-3.5 w-3.5" />
                </ToolbarButton>
                <ToolbarButton label="Heading 2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
                  <Heading2 className="h-3.5 w-3.5" />
                </ToolbarButton>
                <span className="mx-1 h-5 w-px bg-white/8" />
                <ToolbarButton label="Bullet list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
                  <List className="h-3.5 w-3.5" />
                </ToolbarButton>
                <ToolbarButton label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
                  <ListOrdered className="h-3.5 w-3.5" />
                </ToolbarButton>
                <ToolbarButton label="Quote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
                  <Quote className="h-3.5 w-3.5" />
                </ToolbarButton>
                <ToolbarButton label="Code block" active={editor.isActive("codeBlock")} onClick={() => editor.chain().focus().toggleCodeBlock().run()}>
                  <Code2 className="h-3.5 w-3.5" />
                </ToolbarButton>
                <ToolbarButton label="Link" active={editor.isActive("link")} onClick={setLink}>
                  <Link2 className="h-3.5 w-3.5" />
                </ToolbarButton>
                <span className="mx-1 h-5 w-px bg-white/8" />
                <ToolbarButton label="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}>
                  <Undo2 className="h-3.5 w-3.5" />
                </ToolbarButton>
                <ToolbarButton label="Redo" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}>
                  <Redo2 className="h-3.5 w-3.5" />
                </ToolbarButton>
                <div className="ml-auto flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">
                  <FileText className="h-2.5 w-2.5" /> {wordCount} kata
                </div>
              </div>

              <div className="max-h-[500px] min-h-[320px] overflow-y-auto px-5 py-4">
                <EditorContent editor={editor} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/6 px-4 py-3">
                <div className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">
                  {activeNote ? `dibuat ${relativeTime(activeNote.created_at)} · ${activeNote.is_pinned ? "pinned" : "regular"}` : "catatan baru"}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button variant="ghost" size="sm" onClick={() => setDirty(true)}>
                    Tandai simpan
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={!activeNote}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => activeNote && setDeleteTarget(activeNote)}
                  >
                    Hapus
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <PageLoader label="Menyiapkan editor Tiptap..." />
          )}
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: Pin, title: "Pin & tag", text: "Catatan penting naik ke atas dan bisa difilter lewat tag atau pencarian teks penuh." },
          { icon: WandSparkles, title: "Rich formatting", text: "Heading, list, quote, code block, tautan, undo/redo, dan shortcut keyboard Tiptap." },
          { icon: FileText, title: "Autosave aman", text: "Debounce 900 ms, tersimpan ke SQLite backend dan audit trail setiap perubahan." },
        ].map((item) => (
          <Card key={item.title} padded={false} className="p-4">
            <div className="flex items-center gap-2">
              <item.icon className="h-4 w-4 text-violet-300" />
              <p className="text-xs font-semibold text-slate-100">{item.title}</p>
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">{item.text}</p>
          </Card>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void deleteNote()}
        title="Hapus catatan ini?"
        description={deleteTarget?.title}
        loading={remove.isPending}
      />
    </div>
  );
}
