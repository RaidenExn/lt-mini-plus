import { useState, useMemo } from 'react'
import { Box, Group, Text, Tooltip, Button, ScrollArea, Paper, Stack } from '@mantine/core'
import { ExternalLink, FileText, Download } from 'lucide-react'
import { AppCard } from './common/AppCard'

interface ClinicalSummaryProps {
  encounterData: { summaryHtml: string; selected: any } | null
  getSummaryPdfUrl: (selected: any) => string
  openPdfInNewTab: (url: string) => void
}

interface SummaryMetadataItem { label: string; value: string }
interface SummaryFieldItem { label?: string; content: string }
interface SummaryCategory { title: string; fields: SummaryFieldItem[] }
interface ParsedClinicalSummary { metadata: SummaryMetadataItem[]; categories: SummaryCategory[]; rawFallbackHtml?: string; doctorSignature?: string }

const CATEGORY_NAMES_REGEX = /^(Subjective|Objective|Assessment|Plan|Examination|Diagnosis|Orders|History)\s*Notes?/i
const SIGNATURE_REGEX = /(Doctor\s*Signature|Authorized\s*Signature|Treating\s*Physician|Signature\s*:)/i

function loadJsPdf(): Promise<any> {
  return new Promise((resolve, reject) => {
    if ((window as any).jspdf) return resolve((window as any).jspdf.jsPDF)
    const s = document.createElement('script')
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
    s.onload = () => resolve((window as any).jspdf.jsPDF)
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

    let doctorSignature = ''
    const lastTable = tables[tables.length - 1]
    if (lastTable && (lastTable.getAttribute('align') === 'right' || lastTable.textContent?.includes('Dr.') || lastTable.textContent?.includes('Doctor'))) {
      doctorSignature = lastTable.textContent?.replace(/\s+/g, ' ').trim() || ''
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
            cleanContent = cleanContent.split('\n').filter((l) => !CATEGORY_NAMES_REGEX.test(l.trim()) && !SIGNATURE_REGEX.test(l.trim())).join('\n').trim()
            if (cleanContent) fields.push({ label: fieldLabel, content: cleanContent })
          }
        } else {
          let cleanContent = new DOMParser().parseFromString(blockHtml, 'text/html').body.textContent?.replace(/\n\s*\n/g, '\n').trim() || ''
          cleanContent = cleanContent.split('\n').filter((l) => !CATEGORY_NAMES_REGEX.test(l.trim()) && !SIGNATURE_REGEX.test(l.trim())).join('\n').trim()
          if (cleanContent) fields.push({ content: cleanContent })
        }

        if (fields.length > 0) categories.push({ title: current.title, fields })
      }
    }

    return { metadata, categories, doctorSignature, rawFallbackHtml: categories.length === 0 ? htmlString : undefined }
  } catch (err) {
    return { metadata: [], categories: [], rawFallbackHtml: htmlString }
  }
}

export function ClinicalSummary({ encounterData, getSummaryPdfUrl, openPdfInNewTab }: ClinicalSummaryProps) {
  const [loadingPdf, setLoadingPdf] = useState(false)
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  const parsed = useMemo(() => parseEmrSummaryHtml(encounterData?.summaryHtml || ''), [encounterData?.summaryHtml])

  if (!encounterData) return null

  const doctorName = parsed.metadata.find((m) => m.label.toUpperCase().includes('DOCTOR'))?.value || ''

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

  const handleDownloadVectorPdf = async () => {
    if (!parsed) return
    setDownloadingPdf(true)

    try {
      const JSJsPdf = await loadJsPdf()
      const doc = new JSJsPdf('p', 'mm', 'a4')

      const patientName = parsed.metadata.find((m) => m.label.toUpperCase().includes('NAME'))?.value || 'Patient'
      const mpi = parsed.metadata.find((m) => m.label.toUpperCase().includes('MPI'))?.value || ''
      const safeName = patientName.replace(/[^a-zA-Z0-9_-]/g, '_')

      let y = 14

      // Header Title
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(13)
      doc.setTextColor(217, 72, 15)
      doc.text('CLINICAL SUMMARY', 14, y)
      y += 3

      // Accent Line
      doc.setDrawColor(245, 159, 0)
      doc.setLineWidth(0.6)
      doc.line(14, y, 196, y)
      y += 6

      // Metadata Banner
      if (parsed.metadata.length > 0) {
        const rowCount = Math.ceil(parsed.metadata.length / 3)
        const metaBoxHeight = Math.max(12, rowCount * 10 + 2)

        doc.setFillColor(248, 249, 250)
        doc.setDrawColor(233, 236, 239)
        doc.setLineWidth(0.3)
        doc.roundedRect(14, y, 182, metaBoxHeight, 1.5, 1.5, 'FD')

        let mX = 18
        let mY = y + 5
        let colIdx = 0

        parsed.metadata.forEach((m) => {
          doc.setFont('helvetica', 'bold')
          doc.setFontSize(6.5)
          doc.setTextColor(120, 120, 120)
          doc.text(m.label.toUpperCase(), mX, mY)

          doc.setFont('helvetica', 'bold')
          doc.setFontSize(8.5)
          doc.setTextColor(20, 20, 20)
          const truncatedVal = m.value.length > 28 ? m.value.substring(0, 26) + '...' : m.value || '-'
          doc.text(truncatedVal, mX, mY + 4.5)

          colIdx++
          if (colIdx % 3 === 0) {
            colIdx = 0
            mX = 18
            mY += 10
          } else {
            mX += 60
          }
        })

        y += metaBoxHeight + 6
      }

      // Categories
      for (const cat of parsed.categories) {
        if (y > 250) {
          doc.addPage()
          y = 14
        }

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(9.5)
        doc.setTextColor(217, 72, 15)
        doc.text(cat.title.toUpperCase(), 18, y + 4)

        doc.setFillColor(245, 159, 0)
        doc.rect(14, y, 2, 6, 'F')
        y += 8

        for (const field of cat.fields) {
          if (y > 255) {
            doc.addPage()
            y = 14
          }

          if (field.label) {
            doc.setFont('helvetica', 'bold')
            doc.setFontSize(7.5)
            doc.setTextColor(110, 110, 110)
            doc.text(field.label.toUpperCase(), 18, y)
            y += 3.5
          }

          doc.setFont('helvetica', 'normal')
          doc.setFontSize(8.5)
          doc.setTextColor(30, 30, 30)

          const lines = doc.splitTextToSize(field.content, 174)
          for (const line of lines) {
            if (y > 260) {
              doc.addPage()
              y = 14
            }
            doc.text(line, 18, y)
            y += 4
          }
          y += 2
        }
        y += 4
      }

      // Bottom Right Signature Block
      if (y > 255) {
        doc.addPage()
        y = 250
      } else {
        y = Math.max(y + 10, 250)
      }

      doc.setDrawColor(200, 200, 200)
      doc.setLineWidth(0.3)
      doc.line(135, y, 196, y)

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(30, 30, 30)
      const sigName = doctorName || parsed.doctorSignature || 'Authorized Physician'
      doc.text(sigName, 196, y + 4, { align: 'right' })

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
      doc.setTextColor(120, 120, 120)
      doc.text('Treating Physician / Authorized Signature', 196, y + 7.5, { align: 'right' })

      doc.save(`Clinical_Summary_${safeName}_${mpi || 'ENC'}.pdf`)
    } catch (err) {
      console.error('Vector PDF generation failed:', err)
    } finally {
      setDownloadingPdf(false)
    }
  }

  return (
    <AppCard p={0} h="100%" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Top Action Bar */}
      <Group justify="space-between" align="center" gap="xs" px="md" pt="md" pb="xs" style={{ borderBottom: '1px solid var(--mantine-color-border)' }}>
        <Group gap="xs">
          <FileText size={14} color="orange" />
          <Text size="xs" fw={800}>CLINICAL SUMMARY</Text>
        </Group>

        <Group gap={6}>
          <Tooltip label="Download ultra-light vector PDF" openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
            <Button size="xxs" variant="light" color="orange" loading={downloadingPdf} leftSection={<Download size={11} />} onClick={handleDownloadVectorPdf} fz={10} h={22} px={8}>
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

      {/* Document Page Canvas */}
      <Box flex={1} style={{ overflow: 'hidden', minHeight: 0 }}>
        <ScrollArea h="100%" type="auto">
          <Box p="md">
            <Paper p="md" radius="xs" withBorder style={{ backgroundColor: 'var(--mantine-color-body)', boxShadow: 'var(--mantine-shadow-xs)' }}>
              <Stack gap="md">
                {/* Header Title & Accent Line */}
                <Box>
                  <Text size="xs" fw={800} c="orange" style={{ letterSpacing: '0.05em' }}>
                    CLINICAL SUMMARY
                  </Text>
                  <Box style={{ height: '2px', backgroundColor: '#f59f00', marginTop: '4px', borderRadius: '1px' }} />
                </Box>

                {/* Metadata Banner */}
                {parsed.metadata.length > 0 && (
                  <Paper p="xs" px="sm" radius="xs" withBorder style={{ backgroundColor: 'var(--mantine-color-gray-0, var(--mantine-color-dark-6))', borderColor: 'var(--mantine-color-gray-2, var(--mantine-color-dark-4))' }}>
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

                {/* Categories */}
                {parsed.categories.length > 0 ? (
                  parsed.categories.map((cat, catIdx) => (
                    <Box key={catIdx}>
                      <Group gap="xs" align="center" mb={6}>
                        <Box style={{ width: '3px', height: '14px', backgroundColor: '#f59f00', borderRadius: '1px' }} />
                        <Text size="xs" fw={800} tt="uppercase" c="orange" style={{ letterSpacing: '0.04em' }}>
                          {cat.title}
                        </Text>
                      </Group>

                      <Stack gap="xs" pl="sm">
                        {cat.fields.map((field, fieldIdx) => (
                          <Box key={fieldIdx}>
                            {field.label && <Text size="10px" fw={700} c="dimmed" tt="uppercase" mb={1}>{field.label}</Text>}
                            <Text size="xs" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.45, wordBreak: 'break-word' }}>{field.content}</Text>
                          </Box>
                        ))}
                      </Stack>
                    </Box>
                  ))
                ) : parsed.rawFallbackHtml ? (
                  <Box style={{ lineHeight: 1.45, fontSize: '12px' }} dangerouslySetInnerHTML={{ __html: parsed.rawFallbackHtml }} />
                ) : (
                  <Text size="xs" c="dimmed" ta="center" py="md">No clinical summary recorded.</Text>
                )}

                {/* Bottom-Right Physician Signature Block */}
                {(parsed.categories.length > 0 || parsed.metadata.length > 0) && (
                  <Group justify="flex-end" mt="xl" pt="sm">
                    <Stack gap={2} align="flex-end" style={{ width: '220px', borderTop: '1px solid var(--mantine-color-border)', paddingTop: '6px' }}>
                      <Text size="xs" fw={800} ta="right">{doctorName || parsed.doctorSignature || 'Authorized Physician'}</Text>
                      <Text size="10px" c="dimmed" ta="right">Treating Physician / Authorized Signature</Text>
                    </Stack>
                  </Group>
                )}
              </Stack>
            </Paper>
          </Box>
        </ScrollArea>
      </Box>
    </AppCard>
  )
}
