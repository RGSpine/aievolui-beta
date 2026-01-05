"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";

interface PageHeaderProps {
  title: string;
  backHref?: string;
  showBack?: boolean;
}

export function PageHeader({ title, backHref = "/dashboard", showBack = true }: PageHeaderProps) {
  return (
    <div className="flex items-center gap-4 mb-8">
      {showBack && (
        <Link href={backHref}>
          <Button
            variant="ghost"
            size="sm"
            className="text-slate-300 hover:text-slate-100 hover:bg-slate-800"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar
          </Button>
        </Link>
      )}
      <h1 className="text-3xl font-bold text-slate-100">{title}</h1>
    </div>
  );
}

