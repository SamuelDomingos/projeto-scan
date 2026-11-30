"use client"

import type { ScanDetail } from "@/lib/api"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { FindingList } from "@/components/scan/finding-list"

export function FindingsCard({ scan }: { scan: ScanDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">
          Achados ({scan.findings.length})
        </CardTitle>
        <CardDescription>
          Ordenados da maior para a menor severidade. Abra para ver evidência,
          correção e o prompt de correção por IA.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <FindingList findings={scan.findings} />
      </CardContent>
    </Card>
  )
}
