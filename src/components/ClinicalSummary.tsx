import { useState, useMemo } from 'react'
import { Box, Group, Text, Tooltip, Button, ScrollArea, Paper, Stack } from '@mantine/core'
import { ExternalLink, FileText, Printer } from 'lucide-react'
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

    // Locate category table banners (e.g. <table bgcolor="...">)
    const categoryTables = tables.filter((t) => {
      const bg = t.getAttribute('bgcolor')
      const style = t.getAttribute('style') || ''
      return bg || style.includes('background') || t.textContent?.includes('Notes') || t.textContent?.includes('History')
    })

    if (categoryTables.length > 0) {
      const bodyHtml = doc.body.innerHTML

      // Find all category banner positions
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

          // Split block by bold label tags e.g. <b>Field Name : </b>
          const fieldParts = blockHtml.split(/<b>\s*([^:<]+?)\s*:\s*<\/b>/gi)

          if (fieldParts.length > 1) {
            for (let fIdx = 1; fIdx < fieldParts.length; fIdx += 2) {
              const fieldLabel = fieldParts[fIdx].trim()
              let rawContent = fieldParts[fIdx + 1] || ''

              // Clean HTML formatting in content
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

              // Filter out trailing duplicate category titles at bottom of content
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

    // Fallback if structured parsing yields no categories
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

  const handlePrintSummaryUi = () => {
    if (!parsed) return

    const patientName = parsed.metadata.find((m) => m.label.toUpperCase().includes('NAME'))?.value || 'Patient'
    const mpi = parsed.metadata.find((m) => m.label.toUpperCase().includes('MPI'))?.value || ''

    const printWindowHtml = `
<!DOCTYPE html>
<html>
<head>
  <title>Clinical Summary - ${patientName} ${mpi ? `(${mpi})` : ''}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #111;
      background: #fff;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.4;
    }
    .header-title {
      font-size: 14px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-bottom: 2px solid #f59f00;
      padding-bottom: 4px;
      margin-bottom: 12px;
      color: #333;
    }
    .meta-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 16px;
      background: #f8f9fa;
      border: 1px solid #e9ecef;
      border-radius: 4px;
      padding: 8px 12px;
      margin-bottom: 14px;
    }
    .meta-item { flex: 1 1 140px; }
    .meta-label { font-size: 8px; font-weight: 700; color: #666; text-transform: uppercase; letter-spacing: 0.04em; }
    .meta-val { font-size: 10px; font-weight: 700; color: #111; margin-top: 1px; }
    .cat-card {
      border: 1px solid #e9ecef;
      border-left: 4px solid #f59f00;
      border-radius: 4px;
      padding: 8px 12px;
      margin-bottom: 10px;
      page-break-inside: avoid;
    }
    .cat-title {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      color: #d9480f;
      letter-spacing: 0.03em;
      margin-bottom: 6px;
    }
    .field-box { margin-bottom: 6px; }
    .field-label { font-size: 9px; font-weight: 700; color: #666; text-transform: uppercase; margin-bottom: 1px; }
    .field-content { font-size: 10.5px; white-space: pre-wrap; color: #222; }
  </style>
</head>
<body>
  <div class="header-title">Clinical Summary</div>
  ${
    parsed.metadata.length > 0
      ? `<div class="meta-grid">
    ${parsed.metadata
      .map(
        (m) => `<div class="meta-item">
      <div class="meta-label">${m.label}</div>
      <div class="meta-val">${m.value || '-'}</div>
    </div>`
      )
      .join('')}
  </div>`
      : ''
  }
  ${parsed.categories
    .map(
      (cat) => `<div class="cat-card">
    <div class="cat-title">${cat.title}</div>
    ${cat.fields
      .map(
        (f) => `<div class="field-box">
      ${f.label ? `<div class="field-label">${f.label}</div>` : ''}
      <div class="field-content">${f.content}</div>
    </div>`
      )
      .join('')}
  </div>`
    )
    .join('')}
</body>
</html>`

    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (doc) {
      doc.open()
      doc.write(printWindowHtml)
      doc.close()
      setTimeout(() => {
        iframe.contentWindow?.focus()
        iframe.contentWindow?.print()
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe)
          }
        }, 1000)
      }, 50)
    }
  }

  return (
    <AppCard p={0} h="100%" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Card Header matching other cards with Open PDF and Print UI PDF buttons inline */}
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
          <Tooltip label="Print exact UI summary layout as PDF" openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
            <Button
              size="xxs"
              variant="light"
              color="orange"
              leftSection={<Printer size={11} />}
              onClick={handlePrintSummaryUi}
              fz={10}
              h={22}
              px={8}
            >
              Print UI PDF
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
