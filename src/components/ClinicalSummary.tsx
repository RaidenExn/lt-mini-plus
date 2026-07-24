import { useState, useMemo } from 'react'
import { Box, Group, Text, Tooltip, Button, ScrollArea, Paper, Stack } from '@mantine/core'
import { ExternalLink, FileText, Download } from 'lucide-react'
import { AppCard } from './common/AppCard'
import { useThemeStore } from '../theme'

interface ClinicalSummaryProps {
  encounterData: {
    summaryHtml: string
    selected: any
  } | null
  getSummaryPdfUrl: (selected: any) => string
  openPdfInNewTab: (url: string) => void
}

interface SummaryMetadataItem {
  label: string
  value: string
}

interface SummaryFieldItem {
  label?: string
  content: string
}

interface SummaryCategory {
  title: string
  fields: SummaryFieldItem[]
}

interface ParsedClinicalSummary {
  metadata: SummaryMetadataItem[]
  categories: SummaryCategory[]
  rawFallbackHtml?: string
}

const CATEGORY_NAMES_REGEX = /^(Subjective|Objective|Assessment|Plan|Examination|Diagnosis|Orders|History)\s*Notes?/i

function loadHtml2Pdf(): Promise<any> {
  return new Promise((resolve, reject) => {
    if ((window as any).html2pdf) {
      resolve((window as any).html2pdf)
      return
    }
    const script = document.createElement('script')
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js'
    script.onload = () => resolve((window as any).html2pdf)
    script.onerror = () => reject(new Error('Failed to load html2pdf library'))
    document.head.appendChild(script)
  })
}

function parseEmrSummaryHtml(htmlString: string): ParsedClinicalSummary {
  if (!htmlString) return { metadata: [], categories: [] }

  try {
    const parser = new DOMParser()
    const doc = parser.parseFromString(htmlString, 'text/html')

    // 1. Dynamic Header Metadata Extraction
    const metadata: SummaryMetadataItem[] = []
    const tables = Array.from(doc.querySelectorAll('table'))

    for (const tbl of tables) {
      const text = tbl.textContent || ''
      if (text.includes('Patient Name') || text.includes('MPI') || text.includes('Doctor')) {
        const tds = Array.from(tbl.querySelectorAll('td'))
        for (let i = 0; i < tds.length; i++) {
          const bTag = tds[i].querySelector('b, strong')?.textContent?.trim()
          if (bTag && i + 1 < tds.length) {
            let val = tds[i + 1].textContent?.trim() || ''
            if (val.startsWith(':')) val = val.substring(1).trim()
            val = val.replace(/^&nbsp;/g, '').trim()
            if (bTag && val) {
              metadata.push({ label: bTag.replace(/:$/, '').trim(), value: val })
            }
            i++ // Skip value cell
          }
        }
        break
      }
    }

    // 2. Dynamic Category & Field Extraction
    const categories: SummaryCategory[] = []

    const categoryTables = tables.filter((t) => {
      const bg = t.getAttribute('bgcolor')
      const style = t.getAttribute('style') || ''
      return bg || style.includes('background') || t.textContent?.includes('Notes') || t.textContent?.includes('History')
    })

    if (categoryTables.length > 0) {
      const bodyHtml = doc.body.innerHTML

      const catMatches: Array<{ title: string; index: number }> = []
      const catRegex = /<table[^>]*bgcolor=["']?[^"'>]+["']?[^>]*>[\s\S]*?<b>\s*([^<]+)\s*<\/b>[\s\S]*?<\/table>/gi
      let match: RegExpExecArray | null

      while ((match = catRegex.exec(bodyHtml)) !== null) {
        catMatches.push({
          title: match[1].replace(/&nbsp;/g, ' ').trim(),
          index: match.index + match[0].length
        })
      }

      if (catMatches.length > 0) {
        for (let idx = 0; idx < catMatches.length; idx++) {
          const current = catMatches[idx]
          const nextIndex = idx + 1 < catMatches.length ? catMatches[idx + 1].index : bodyHtml.length
          const blockHtml = bodyHtml.substring(current.index, nextIndex)

          const blockDoc = parser.parseFromString(blockHtml, 'text/html')
          const fields: SummaryFieldItem[] = []

          const fieldParts = blockHtml.split(/<b>\s*([^:<]+?)\s*:\s*<\/b>/gi)

          if (fieldParts.length > 1) {
            for (let fIdx = 1; fIdx < fieldParts.length; fIdx += 2) {
              const fieldLabel = fieldParts[fIdx].trim()
              let rawContent = fieldParts[fIdx + 1] || ''

              rawContent = rawContent
                .replace(/<div style=["']?line-height:[^"'>]+["']?>/gi, '')
                .replace(/<\/div>/gi, '')
                .replace(/<br\s*\/?>/gi, '\n')
                .replace(/<hr[^>]*>/gi, '')
                .replace(/<table[\s\S]*?<\/table>/gi, (tblHtml) => {
                  const tblDoc = parser.parseFromString(tblHtml, 'text/html')
                  return tblDoc.body.textContent || ''
                })

              let cleanContent = parser
                .parseFromString(rawContent, 'text/html')
                .body.textContent?.replace(/\n\s*\n/g, '\n')
                .trim() || ''

              cleanContent = cleanContent
                .split('\n')
                .filter((line) => !CATEGORY_NAMES_REGEX.test(line.trim()))
                .join('\n')
                .trim()

              if (cleanContent) {
                fields.push({
                  label: fieldLabel,
                  content: cleanContent
                })
              }
            }
          } else {
            let cleanContent = blockDoc.body.textContent?.replace(/\n\s*\n/g, '\n').trim() || ''
            cleanContent = cleanContent
              .split('\n')
              .filter((line) => !CATEGORY_NAMES_REGEX.test(line.trim()))
              .join('\n')
              .trim()

            if (cleanContent) {
              fields.push({ content: cleanContent })
            }
          }

          if (fields.length > 0) {
            categories.push({
              title: current.title,
              fields
            })
          }
        }
      }
    }

    let rawFallbackHtml = ''
    if (categories.length === 0) {
      let clean = htmlString
        .replace(/<!DOCTYPE html>/gi, '')
        .replace(/<body[^>]*>/gi, '')
        .replace(/<\/body>/gi, '')
        .replace(/<\/html>/gi, '')
      clean = clean.replace(/<table[\s\S]*?Patient Name[\s\S]*?<\/table>/gi, '')
      rawFallbackHtml = clean.trim()
    }

    return { metadata, categories, rawFallbackHtml }
  } catch (err) {
    console.error('[ClinicalSummary] Error parsing summary HTML:', err)
    return { metadata: [], categories: [], rawFallbackHtml: htmlString }
  }
}

export function ClinicalSummary({ encounterData, getSummaryPdfUrl, openPdfInNewTab }: ClinicalSummaryProps) {
  const primaryColor = useThemeStore((state) => state.primaryColor)
  const [loadingPdf, setLoadingPdf] = useState(false)
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  const parsed = useMemo(() => {
    return parseEmrSummaryHtml(encounterData?.summaryHtml || '')
  }, [encounterData?.summaryHtml])

  if (!encounterData) return null

  const handleOpenPdf = async () => {
    if (!encounterData?.selected) return
    setLoadingPdf(true)
    try {
      const url = getSummaryPdfUrl(encounterData.selected)
      if (url) {
        openPdfInNewTab(url)
      }
    } catch (err) {
      console.error('Failed to open summary PDF:', err)
    } finally {
      setLoadingPdf(false)
    }
  }

  const handleDownloadSummaryPdf = async () => {
    if (!parsed) return
    setDownloadingPdf(true)

    try {
      const html2pdf = await loadHtml2Pdf()

      const patientName = parsed.metadata.find((m) => m.label.toUpperCase().includes('NAME'))?.value || 'Patient'
      const mpi = parsed.metadata.find((m) => m.label.toUpperCase().includes('MPI'))?.value || ''
      const safePatientName = patientName.replace(/[^a-zA-Z0-9_-]/g, '_')

      const container = document.createElement('div')
      container.style.position = 'absolute'
      container.style.left = '-9999px'
      container.style.top = '-9999px'
      container.style.width = '750px'
      container.style.backgroundColor = '#ffffff'
      container.style.padding = '20px'
      container.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      container.style.color = '#111'

      container.innerHTML = `
        <div style="font-size: 14px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 2px solid #f59f00; padding-bottom: 4px; margin-bottom: 12px; color: #333;">
          Clinical Summary
        </div>
        ${
          parsed.metadata.length > 0
            ? `<div style="display: flex; flex-wrap: wrap; gap: 8px 16px; background: #f8f9fa; border: 1px solid #e9ecef; border-radius: 4px; padding: 8px 12px; margin-bottom: 14px;">
          ${parsed.metadata
            .map(
              (m) => `<div style="flex: 1 1 140px;">
            <div style="font-size: 8px; font-weight: 700; color: #666; text-transform: uppercase; letter-spacing: 0.04em;">${m.label}</div>
            <div style="font-size: 10px; font-weight: 700; color: #111; margin-top: 1px;">${m.value || '-'}</div>
          </div>`
            )
            .join('')}
        </div>`
            : ''
        }
        ${parsed.categories
          .map(
            (cat) => `<div style="border: 1px solid #e9ecef; border-left: 4px solid #f59f00; border-radius: 4px; padding: 8px 12px; margin-bottom: 10px; page-break-inside: avoid;">
          <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #d9480f; letter-spacing: 0.03em; margin-bottom: 6px;">${cat.title}</div>
          ${cat.fields
            .map(
              (f) => `<div style="margin-bottom: 6px;">
            ${f.label ? `<div style="font-size: 9px; font-weight: 700; color: #666; text-transform: uppercase; margin-bottom: 1px;">${f.label}</div>` : ''}
            <div style="font-size: 10.5px; white-space: pre-wrap; color: #222; line-height: 1.4;">${f.content}</div>
          </div>`
            )
            .join('')}
        </div>`
          )
          .join('')}
      `

      document.body.appendChild(container)

      const opt = {
        margin: [10, 10, 10, 10],
        filename: `Clinical_Summary_${safePatientName}_${mpi || 'ENC'}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      }

      await html2pdf().set(opt).from(container).save()

      if (document.body.contains(container)) {
        document.body.removeChild(container)
      }
    } catch (err) {
      console.error('Failed to download UI PDF:', err)
    } finally {
      setDownloadingPdf(false)
    }
  }

  return (
    <AppCard p={0} h="100%" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Card Header matching other cards with Download UI PDF and Open PDF buttons inline */}
      <Group
        justify="space-between"
        align="center"
        gap="xs"
        px="md"
        pt="md"
        pb="xs"
        style={{ borderBottom: '1px solid var(--mantine-color-border)' }}
      >
        <Group gap="xs">
          <FileText size={14} color="orange" />
          <Text size="xs" fw={800}>
            CLINICAL SUMMARY
          </Text>
        </Group>

        <Group gap={6}>
          <Tooltip label="Instantly download exact UI summary layout as PDF file" openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
            <Button
              size="xxs"
              variant="light"
              color="orange"
              loading={downloadingPdf}
              leftSection={<Download size={11} />}
              onClick={handleDownloadSummaryPdf}
              fz={10}
              h={22}
              px={8}
            >
              Download PDF
            </Button>
          </Tooltip>

          <Tooltip label="Open direct printable PDF summary from remote EHR" openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
            <Button
              size="xxs"
              variant="outline"
              color="orange"
              loading={loadingPdf}
              leftSection={<ExternalLink size={11} />}
              onClick={handleOpenPdf}
              fz={10}
              h={22}
              px={8}
            >
              Open PDF
            </Button>
          </Tooltip>
        </Group>
      </Group>

      {/* Main Scrollable Content Area */}
      <Box flex={1} style={{ overflow: 'hidden', minHeight: 0 }}>
        <ScrollArea h="100%" type="auto">
          <Stack gap="sm" p="md">
            {/* Flexible Telemetry Banner preventing text clipping */}
            {parsed.metadata.length > 0 && (
              <Paper p="xs" px="sm" radius="sm" withBorder style={{ backgroundColor: 'var(--mantine-color-body)' }}>
                <Group gap="md" align="flex-start" wrap="wrap">
                  {parsed.metadata.map((item, idx) => {
                    const isLongField = item.label.toUpperCase().includes('NAME') || item.label.toUpperCase().includes('DOCTOR')
                    return (
                      <Box
                        key={idx}
                        style={{
                          flex: isLongField ? '1 1 200px' : '0 1 auto',
                          minWidth: isLongField ? '180px' : '110px'
                        }}
                      >
                        <Text size="8px" c="dimmed" fw={700} tt="uppercase" style={{ letterSpacing: '0.04em' }}>
                          {item.label}
                        </Text>
                        <Tooltip label={item.value} disabled={!item.value} openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                          <Text
                            size="xs"
                            fw={700}
                            style={{
                              lineHeight: 1.3,
                              wordBreak: 'break-word',
                              whiteSpace: 'normal'
                            }}
                          >
                            {item.value || '-'}
                          </Text>
                        </Tooltip>
                      </Box>
                    )
                  })}
                </Group>
              </Paper>
            )}

            {/* Parsed Dynamic EMR Categories & Fields */}
            {parsed.categories.length > 0 ? (
              parsed.categories.map((cat, catIdx) => (
                <Paper
                  key={catIdx}
                  p="xs"
                  px="sm"
                  radius="sm"
                  withBorder
                  style={{
                    borderLeft: `3px solid var(--mantine-color-${primaryColor}-filled)`,
                    backgroundColor: 'var(--mantine-color-body)'
                  }}
                >
                  <Text size="xs" fw={800} tt="uppercase" c={primaryColor} mb={6} style={{ letterSpacing: '0.03em' }}>
                    {cat.title}
                  </Text>

                  <Stack gap="xs">
                    {cat.fields.map((field, fieldIdx) => (
                      <Box key={fieldIdx}>
                        {field.label && (
                          <Text size="10px" fw={700} c="dimmed" tt="uppercase" mb={1}>
                            {field.label}
                          </Text>
                        )}
                        <Text size="xs" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.45, wordBreak: 'break-word' }}>
                          {field.content}
                        </Text>
                      </Box>
                    ))}
                  </Stack>
                </Paper>
              ))
            ) : parsed.rawFallbackHtml ? (
              <Box
                style={{
                  lineHeight: 1.45,
                  fontSize: '12px'
                }}
                dangerouslySetInnerHTML={{ __html: parsed.rawFallbackHtml }}
              />
            ) : (
              <Text size="xs" c="dimmed" ta="center" py="md">
                No clinical summary recorded.
              </Text>
            )}
          </Stack>
        </ScrollArea>
      </Box>
    </AppCard>
  )
}
