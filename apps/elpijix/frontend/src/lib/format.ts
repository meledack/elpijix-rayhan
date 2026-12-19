import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Role } from "../types";

export function cn(...inputs: ClassValue[]): string { return twMerge(clsx(inputs)); }

export function formatCurrency(value: number, maximumFractionDigits = 0): string {
  if (!Number.isFinite(value)) return "Rp 0";
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits }).format(value).replace(/\s/g, " ");
}

export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const absolute = Math.abs(value);
  if (absolute >= 1_000_000_000) return `${(value / 1_000_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
  if (absolute >= 1_000_000) return `${(value / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  if (absolute >= 1_000) return `${(value / 1_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} rb`;
  return value.toLocaleString("id-ID", { maximumFractionDigits: 0 });
}

export function formatNumber(value: number, maximumFractionDigits = 0): string {
  return (Number.isFinite(value) ? value : 0).toLocaleString("id-ID", { maximumFractionDigits });
}

export function formatPercent(value: number, digits = 1): string { return `${formatNumber(value, digits)}%`; }
export function formatDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(date);
}
export function formatDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(date);
}
export function formatTime(value = new Date()): string { return new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Jakarta" }).format(value); }
export function getRoleLabel(role: Role): string { return role === "admin" ? "Admin" : role === "petugas" ? "Petugas" : "Warga"; }
export function getRoleDetail(role: Role): string { return role === "admin" ? "Admin Agen" : role === "petugas" ? "Petugas Pangkalan" : "Warga"; }
export function initials(name: string): string { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "EX"; }
export function safeNumber(value: unknown, fallback = 0): number { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : fallback; }
