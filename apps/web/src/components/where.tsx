"use client";
import { usePathname } from "next/navigation";
import { areaOf } from "@/lib/nav";
/** The small line above a page's title: which part of the workspace this is. */
export function Where() { const area = areaOf(usePathname()); return area ? <p className="eyebrow mb-1.5!">{area}</p> : null; }
