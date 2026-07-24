import { useState, useMemo } from 'react'
import { Box, Group, Text, Tooltip, Button, ScrollArea, Paper, Stack } from '@mantine/core'
import { ExternalLink, FileText, Download } from 'lucide-react'
import { AppCard } from './common/AppCard'
import { useThemeStore } from '../theme'

interface ClinicalSummaryProps {
  encounterData: { summaryHtml: string; selected: any } | null
  getSummaryPdfUrl: (selected: any) => string
  openPdfInNewTab: (url: string) => void
}

interface SummaryMetadataItem { label: string; value: string }
interface SummaryFieldItem { label?: string; content: string }
interface SummaryCategory { title: string; fields: SummaryFieldItem[] }
interface ParsedClinicalSummary { metadata: SummaryMetadataItem[]; categories: SummaryCategory[]; rawFallbackHtml?: string }

const CATEGORY_NAMES_REGEX = /^(Subjective|Objective|Assessment|Plan|Examination|Diagnosis|Orders|History)\s*Notes?/i

function loadHtml2Pdf(): Promise<any> {
  return new Promise((resolve, reject) => {
    if ((window as any).html2pdf) return resolve((window as any).html2pdf)
    const s = document.createElement('script')
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js'
    s.onload = () => resolve((window as any).html2pdf)
    s.onerror = reject
    document.head.appendChild(s)
  })
}

function parseEmrSummaryHtml(htmlString: string): ParsedClinicalSummary {
  if (!htmlString) return { metadata: [], categories: [] }
  try {
    const doc = new DOMParser().parseFromString(htmlString, 'text/html')
    const metadata: SummaryMetadataItem[] = []
    const tables = Array.from(doc.querySelectorAll('table'))

    for (const tbl of tables) {
      if (tbl.textContent?.includes('Patient Name') || tbl.textContent?.includes('MPI')) {
        const tds = Array.from(tbl.querySelectorAll('td'))
        for (let i = 0; i < tds.length; i++) {
          const bTag = tds[i].querySelector('b, strong')?.textContent?.trim()
          if (bTag && i + 1 < tds.length) {
            let val = tds[i + 1].textContent?.trim() || ''
            if (val.startsWith(':')) val = val.substring(1).trim()
            metadata.push({ label: bTag.replace(/:$/, '').trim(), value: val.replace(/^&nbsp;/g, '').trim() })
            i++
          }
        }
        break
      }
    }

    const categories: SummaryCategory[] = []
    const catTables = tables.filter((t) => t.getAttribute('bgcolor') || t.getAttribute('style')?.includes('background') || t.textContent?.includes('Notes'))

    if (catTables.length > 0) {
      const bodyHtml = doc.body.innerHTML
      const catMatches: Array<{ title: string; index: number }> = []
      const catRegex = /<table[^>]*bgcolor=["']?[^"'>]+["']?[^>]*>[\s\S]*?<b>\s*([^<]+)\s*<\/b>[\s\S]*?<\/table>/gi
      let match: RegExpExecArray | null

      while ((match = catRegex.exec(bodyHtml)) !== null) {
        catMatches.push({ title: match[1].replace(/&nbsp;/g, ' ').trim(), index: match.index + match[0].length })
      }

      for (let idx = 0; idx < catMatches.length; idx++) {
        const current = catMatches[idx]
        const nextIndex = idx + 1 < catMatches.length ? catMatches[idx + 1].index : bodyHtml.length
        const blockHtml = bodyHtml.substring(current.index, nextIndex)

        const fields: SummaryFieldItem[] = []
        const fieldParts = blockHtml.split(/<b>\s*([^:<]+?)\s*:\s*<\/b>/gi)

        if (fieldParts.length > 1) {
          for (let fIdx = 1; fIdx < fieldParts.length; fIdx += 2) {
            const fieldLabel = fieldParts[fIdx].trim()
            let rawContent = (fieldParts[fIdx + 1] || '')
              .replace(/<div style=["']?line-height:[^"'>]+["']?>/gi, '')
              .replace(/<\/div>/gi, '')
              .replace(/<br\s*\/?>/gi, '\n')
              .replace(/<table[\s\S]*?<\/table>/gi, (tbl) => new DOMParser().parseFromString(tbl, 'text/html').body.textContent || '')

            let cleanContent = new DOMParser().parseFromString(rawContent, 'text/html').body.textContent?.replace(/\n\s*\n/g, '\n').trim() || ''
            cleanContent = cleanContent.split('\n').filter((l) => !CATEGORY_NAMES_REGEX.test(l.trim())).join('\n').trim()
            if (cleanContent) fields.push({ label: fieldLabel, content: cleanContent })
          }
        } else {
          let cleanContent = new DOMParser().parseFromString(blockHtml, 'text/html').body.textContent?.replace(/\n\s*\n/g, '\n').trim() || ''
          cleanContent = cleanContent.split('\n').filter((l) => !CATEGORY_NAMES_REGEX.test(l.trim())).join('\n').trim()
          if (cleanContent) fields.push({ content: cleanContent })
        }

        if (fields.length > 0) categories.push({ title: current.title, fields })
      }
    }

    return { metadata, categories, rawFallbackHtml: categories.length === 0 ? htmlString : undefined }
  } catch (err) {
    return { metadata: [], categories: [], rawFallbackHtml: htmlString }
  }
}

export function ClinicalSummary({ encounterData, getSummaryPdfUrl, openPdfInNewTab }: ClinicalSummaryProps) {
  const primaryColor = useThemeStore((state) => state.primaryColor)
  const [loadingPdf, setLoadingPdf] = useState(false)
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  const parsed = useMemo(() => parseEmrSummaryHtml(encounterData?.summaryHtml || ''), [encounterData?.summaryHtml])

  if (!encounterData) return null

  const handleOpenPdf = async () => {
    if (!encounterData?.selected) return
    setLoadingPdf(true)
    try {
      const url = getSummaryPdfUrl(encounterData.selected)
      if (url) openPdfInNewTab(url)
    } finally {
      setLoadingPdf(false)
    }
  }

  const handleDownloadPdf = async () => {
    const el = document.getElementById('clinical-summary-printable')
    if (!el) return
    setDownloadingPdf(true)
    try {
      const html2pdf = await loadHtml2Pdf()
      const patientName = parsed.metadata.find((m) => m.label.toUpperCase().includes('NAME'))?.value || 'Patient'
      const safeName = patientName.replace(/[^a-zA-Z0-9_-]/g, '_')
      await html2pdf().set({
        margin: 8,
        filename: `Clinical_Summary_${safeName}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      }).from(el).save()
    } catch (err) {
      console.error('Download PDF failed:', err)
    } finally {
      setDownloadingPdf(false)
    }
  }

  return (
    <AppCard p={0} h="100%" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <Group justify="space-between" align="center" gap="xs" px="md" pt="md" pb="xs" style={{ borderBottom: '1px solid var(--mantine-color-border)' }}>
        <Group gap="xs">
          <FileText size={14} color="orange" />
          <Text size="xs" fw={800}>CLINICAL SUMMARY</Text>
        </Group>

        <Group gap={6}>
          <Tooltip label="Download exact UI summary as PDF file" openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
            <Button size="xxs" variant="light" color="orange" loading={downloadingPdf} leftSection={<Download size={11} />} onClick={handleDownloadPdf} fz={10} h={22} px={8}>
              Download PDF
            </Button>
          </Tooltip>

          <Tooltip label="Open direct printable PDF summary from remote EHR" openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
            <Button size="xxs" variant="outline" color="orange" loading={loadingPdf} leftSection={<ExternalLink size={11} />} onClick={handleOpenPdf} fz={10} h={22} px={8}>
              Open PDF
            </Button>
          </Tooltip>
        </Group>
      </Group>

      <Box flex={1} style={{ overflow: 'hidden', minHeight: 0 }}>
        <ScrollArea h="100%" type="auto">
          <Stack gap="sm" p="md" id="clinical-summary-printable">
            {parsed.metadata.length > 0 && (
              <Paper p="xs" px="sm" radius="sm" withBorder style={{ backgroundColor: 'var(--mantine-color-body)' }}>
                <Group gap="md" align="flex-start" wrap="wrap">
                  {parsed.metadata.map((item, idx) => {
                    const isLongField = item.label.toUpperCase().includes('NAME') || item.label.toUpperCase().includes('DOCTOR')
                    return (
                      <Box key={idx} style={{ flex: isLongField ? '1 1 200px' : '0 1 auto', minWidth: isLongField ? '180px' : '110px' }}>
                        <Text size="8px" c="dimmed" fw={700} tt="uppercase" style={{ letterSpacing: '0.04em' }}>{item.label}</Text>
                        <Text size="xs" fw={700} style={{ lineHeight: 1.3, wordBreak: 'break-word', whiteSpace: 'normal' }}>{item.value || '-'}</Text>
                      </Box>
                    )
                  })}
                </Group>
              </Paper>
            )}

            {parsed.categories.length > 0 ? (
              parsed.categories.map((cat, catIdx) => (
                <Paper key={catIdx} p="xs" px="sm" radius="sm" withBorder style={{ borderLeft: `3px solid var(--mantine-color-${primaryColor}-filled)`, backgroundColor: 'var(--mantine-color-body)' }}>
                  <Text size="xs" fw={800} tt="uppercase" c={primaryColor} mb={6} style={{ letterSpacing: '0.03em' }}>{cat.title}</Text>
                  <Stack gap="xs">
                    {cat.fields.map((field, fieldIdx) => (
                      <Box key={fieldIdx}>
                        {field.label && <Text size="10px" fw={700} c="dimmed" tt="uppercase" mb={1}>{field.label}</Text>}
                        <Text size="xs" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.45, wordBreak: 'break-word' }}>{field.content}</Text>
                      </Box>
                    ))}
                  </Stack>
                </Paper>
              ))
            ) : parsed.rawFallbackHtml ? (
              <Box style={{ lineHeight: 1.45, fontSize: '12px' }} dangerouslySetInnerHTML={{ __html: parsed.rawFallbackHtml }} />
            ) : (
              <Text size="xs" c="dimmed" ta="center" py="md">No clinical summary recorded.</Text>
            )}
          </Stack>
        </ScrollArea>
      </Box>
    </AppCard>
  )
}
