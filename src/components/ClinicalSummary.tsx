import { useState, useMemo } from 'react'
import { Box, Group, Text, Tooltip, Button, ScrollArea, Paper, Stack, Skeleton } from '@mantine/core'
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
const RAW_SIGNATURE_LINE_REGEX = /^(Dr\.?\s+[A-Za-z\s.]+|Consultant|Specialist|Physician|Surgeon|Signature\s*:)/i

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
            const cleanLabel = bTag.replace(/:$/, '').trim()
            let val = tds[i + 1].textContent?.trim() || ''
            if (val.startsWith(':')) val = val.substring(1).trim()
            if (!cleanLabel.toUpperCase().includes('PRINTED')) {
              metadata.push({ label: cleanLabel, value: val.replace(/^&nbsp;/g, '').trim() })
            }
            i++
          }
        }
        break
      }
    }

    // Extract raw signature table/text with internal line breaks preserved
    let doctorSignature = ''
    for (let i = tables.length - 1; i >= 0; i--) {
      const tbl = tables[i]
      const tText = tbl.textContent?.trim() || ''
      if (tText.includes('Signature') || tText.includes('Dr.') || tText.includes('Doctor') || tText.includes('Consultant') || tbl.getAttribute('align') === 'right') {
        const htmlInner = tbl.innerHTML
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<\/p>/gi, '\n')
          .replace(/<\/tr>/gi, '\n')
          .replace(/<\/td>/gi, '\n')
        const plainText = new DOMParser().parseFromString(htmlInner, 'text/html').body.textContent || ''
        doctorSignature = plainText.split('\n').map((s) => s.trim()).filter(Boolean).join('\n')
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
            cleanContent = cleanContent
              .split('\n')
              .filter((l) => {
                const line = l.trim()
                if (!line) return false
                if (CATEGORY_NAMES_REGEX.test(line)) return false
                if (SIGNATURE_REGEX.test(line)) return false
                if (RAW_SIGNATURE_LINE_REGEX.test(line)) return false
                return true
              })
              .join('\n')
              .trim()
            if (cleanContent) fields.push({ label: fieldLabel, content: cleanContent })
          }
        } else {
          let cleanContent = new DOMParser().parseFromString(blockHtml, 'text/html').body.textContent?.replace(/\n\s*\n/g, '\n').trim() || ''
          cleanContent = cleanContent
            .split('\n')
            .filter((l) => {
              const line = l.trim()
              if (!line) return false
              if (CATEGORY_NAMES_REGEX.test(line)) return false
              if (SIGNATURE_REGEX.test(line)) return false
              if (RAW_SIGNATURE_LINE_REGEX.test(line)) return false
              return true
            })
            .join('\n')
            .trim()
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

function parseSignatureDetails(rawSig?: string, fallbackDoctor?: string) {
  if (rawSig) {
    const lines = rawSig.split('\n').map((l) => l.trim()).filter(Boolean)
    if (lines.length >= 2) {
      return { name: lines[0], role: lines.slice(1).join(' ') }
    }

    const text = lines[0] || ''
    const roleRegex = /(Consultant|Specialist|Physician|Surgeon|Officer|Doctor|HOD|Registrar|Practitioner|Dentist|Pediatrician|Cardiologist|Gynecologist|Orthopedic|Neurologist|Dermatologist|Psychiatrist|Anesthetist|Radiologist|Pathologist|Ophthalmologist|ENT|Urologist|Oncologist|Nephrologist|Gastroenterologist)/i
    const roleMatch = text.match(roleRegex)
    if (roleMatch) {
      const roleIndex = text.indexOf(roleMatch[0])
      const name = text.substring(0, roleIndex).trim()
      const role = text.substring(roleIndex).trim()
      if (name) return { name, role }
    }

    if (fallbackDoctor && text.includes(fallbackDoctor)) {
      const name = fallbackDoctor.startsWith('Dr') ? fallbackDoctor : `Dr. ${fallbackDoctor}`
      const role = text.replace(fallbackDoctor, '').trim()
      return { name, role }
    }

    return { name: text, role: '' }
  }

  if (fallbackDoctor) {
    return {
      name: fallbackDoctor.startsWith('Dr') ? fallbackDoctor : `Dr. ${fallbackDoctor}`,
      role: 'Consultant'
    }
  }

  return null
}

export function ClinicalSummary({ encounterData, getSummaryPdfUrl, openPdfInNewTab }: ClinicalSummaryProps) {
  const [loadingPdf, setLoadingPdf] = useState(false)
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  const parsed = useMemo(() => parseEmrSummaryHtml(encounterData?.summaryHtml || ''), [encounterData?.summaryHtml])

  if (!encounterData) return null

  const doctorName = parsed.metadata.find((m) => m.label.toUpperCase().includes('DOCTOR'))?.value || ''
  const sigDetails = parseSignatureDetails(parsed.doctorSignature, doctorName)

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

      // Metadata Banner Layout Computation (Print Date Excluded)
      if (parsed.metadata.length > 0) {
        interface PdfMetaLayout { label: string; valueLines: string[]; width: number }

        const metaItems: PdfMetaLayout[] = parsed.metadata.map((m) => {
          const isLong = m.label.toUpperCase().includes('NAME') || m.label.toUpperCase().includes('DOCTOR') || m.label.toUpperCase().includes('DEPT')
          const width = isLong ? 85 : 42
          doc.setFontSize(8.5)
          doc.setFont('helvetica', 'bold')
          const valueLines = doc.splitTextToSize(m.value || '-', width - 4)
          return { label: m.label.toUpperCase(), valueLines, width }
        })

        const rows: PdfMetaLayout[][] = []
        let currentRow: PdfMetaLayout[] = []
        let currentWidth = 0

        metaItems.forEach((item) => {
          if (currentWidth + item.width > 176 && currentRow.length > 0) {
            rows.push(currentRow)
            currentRow = []
            currentWidth = 0
          }
          currentRow.push(item)
          currentWidth += item.width
        })
        if (currentRow.length > 0) rows.push(currentRow)

        let metaBoxHeight = 4
        rows.forEach((row) => {
          let maxLines = 1
          row.forEach((item) => { maxLines = Math.max(maxLines, item.valueLines.length) })
          metaBoxHeight += 4 + (maxLines * 3.8) + 2
        })

        // Draw Metadata Box
        doc.setFillColor(248, 249, 250)
        doc.setDrawColor(233, 236, 239)
        doc.setLineWidth(0.3)
        doc.roundedRect(14, y, 182, metaBoxHeight, 3, 3, 'FD')

        let mY = y + 4.5
        rows.forEach((row) => {
          let mX = 18
          let maxRowHeight = 0
          row.forEach((item) => {
            doc.setFont('helvetica', 'bold')
            doc.setFontSize(6.5)
            doc.setTextColor(120, 120, 120)
            doc.text(item.label, mX, mY)

            doc.setFont('helvetica', 'bold')
            doc.setFontSize(8.5)
            doc.setTextColor(20, 20, 20)

            let lineY = mY + 4
            item.valueLines.forEach((line: string) => {
              doc.text(line, mX, lineY)
              lineY += 3.8
            })

            const itemHeight = 4 + (item.valueLines.length * 3.8)
            maxRowHeight = Math.max(maxRowHeight, itemHeight)
            mX += item.width
          })
          mY += maxRowHeight + 2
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
          if (y > 250) {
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
            if (y > 255) {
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

      // Render Bottom-Right Signature on EVERY PAGE of the PDF
      const totalPages = doc.getNumberOfPages()
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p)

        const sigY = 278
        doc.setDrawColor(220, 220, 220)
        doc.setLineWidth(0.3)
        doc.line(135, sigY - 5, 196, sigY - 5)

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(8.5)
        doc.setTextColor(30, 30, 30)
        doc.text(sigDetails?.name || 'Authorized Physician', 196, sigY, { align: 'right' })

        if (sigDetails?.role) {
          doc.setFont('helvetica', 'normal')
          doc.setFontSize(7.5)
          doc.setTextColor(120, 120, 120)
          doc.text(sigDetails.role, 196, sigY + 4, { align: 'right' })
        }
      }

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

      {/* Seamless Clean Content Area */}
      <Box flex={1} style={{ overflow: 'hidden', minHeight: 0 }}>
        {!encounterData?.summaryHtml ? (
          <ScrollArea h="100%" type="auto">
            <Stack gap="md" p="md">
              <Paper p="xs" px="sm" radius="sm" style={{ backgroundColor: 'var(--mantine-color-gray-0, var(--mantine-color-dark-6))' }}>
                <Group gap="md" align="center" wrap="wrap">
                  <Skeleton height={18} width={160} radius="xs" />
                  <Skeleton height={18} width={130} radius="xs" />
                  <Skeleton height={18} width={110} radius="xs" />
                  <Skeleton height={18} width={140} radius="xs" />
                </Group>
              </Paper>

              <Stack gap="xs" pl="xs" mt="xs">
                <Skeleton height={14} width="28%" radius="xs" />
                <Skeleton height={12} width="88%" radius="xs" />
                <Skeleton height={12} width="72%" radius="xs" />
                <Skeleton height={14} width="22%" radius="xs" mt="sm" />
                <Skeleton height={12} width="92%" radius="xs" />
                <Skeleton height={12} width="84%" radius="xs" />
                <Skeleton height={12} width="65%" radius="xs" />
              </Stack>
            </Stack>
          </ScrollArea>
        ) : (
          <ScrollArea h="100%" type="auto">
            <Stack gap="md" p="md">
              {/* Seamless Metadata Banner */}
            {parsed.metadata.length > 0 && (
              <Paper p="xs" px="sm" radius="sm" style={{ backgroundColor: 'var(--mantine-color-gray-0, var(--mantine-color-dark-6))' }}>
                <Group gap="md" align="flex-start" wrap="wrap">
                  {parsed.metadata.map((item, idx) => {
                    const isNameOrDoctor = item.label.toUpperCase().includes('NAME') || item.label.toUpperCase().includes('DOCTOR') || item.label.toUpperCase().includes('DEPT')
                    return (
                      <Box key={idx} style={{ flex: isNameOrDoctor ? '1 1 240px' : '0 1 120px', minWidth: isNameOrDoctor ? '220px' : '110px' }}>
                        <Text size="8px" c="dimmed" fw={700} tt="uppercase" style={{ letterSpacing: '0.04em' }}>{item.label}</Text>
                        <Text size="xs" fw={700} style={{ lineHeight: 1.3, wordBreak: 'break-word', whiteSpace: 'normal' }}>{item.value || '-'}</Text>
                      </Box>
                    )
                  })}
                </Group>
              </Paper>
            )}

            {/* Seamless Categories */}
            {parsed.categories.length > 0 ? (
              parsed.categories.map((cat, catIdx) => (
                <Box key={catIdx}>
                  <Group gap="xs" align="center" mb={6}>
                    <Box style={{ width: '3px', height: '14px', backgroundColor: '#f59f00', borderRadius: '2px' }} />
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

            {/* Bottom-Right Signature Block: Line 1 = Doctor Name (Bold), Line 2 = Role (Normal Font Underneath) */}
            {sigDetails && (
              <Group justify="flex-end" mt="lg" pb="xs">
                <Stack gap={2} align="flex-end" style={{ borderTop: '1px solid var(--mantine-color-border)', paddingTop: '6px', minWidth: '180px' }}>
                  <Text size="xs" fw={800} ta="right" style={{ wordBreak: 'break-word', whiteSpace: 'normal' }}>
                    {sigDetails.name}
                  </Text>
                  {sigDetails.role && (
                    <Text size="xs" c="dimmed" fw={400} ta="right" style={{ wordBreak: 'break-word', whiteSpace: 'normal' }}>
                      {sigDetails.role}
                    </Text>
                  )}
                </Stack>
              </Group>
            )}
          </Stack>
        </ScrollArea>
        )}
      </Box>
    </AppCard>
  )
}
