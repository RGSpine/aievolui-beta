"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Crown } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type ProFeatureGateProps = {
  allowed: boolean;
  title: string;
  description: string;
  upsellMessage: string;
  children: ReactNode;
};

export function ProFeatureGate({
  allowed,
  title,
  description,
  upsellMessage,
  children,
}: ProFeatureGateProps) {
  if (allowed) return <>{children}</>;

  return (
    <Card className="border-green-500/30 bg-gradient-to-b from-green-50/50 to-white dark:from-green-950/20 dark:to-slate-900">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-slate-900 dark:text-slate-100">
          <Crown className="h-5 w-5 text-green-600 dark:text-green-400" aria-hidden />
          {title}
          <Badge className="border-green-500/30 bg-green-500/15 text-green-800 dark:text-green-300">
            PRO
          </Badge>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">{upsellMessage}</p>
        <Button
          asChild
          className="bg-gradient-to-r from-green-600 to-emerald-600 text-white hover:from-green-700 hover:to-emerald-700"
        >
          <Link href="/dashboard/planos">Ver planos PRO</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
