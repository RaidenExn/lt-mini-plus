import { useState } from 'react'
import { Box, Group, Text, Tooltip, Button, ScrollArea } from '@mantine/core'
import { AppCard } from './common/AppCard'
import { ExternalLink, FileText } from 'lucide-react'

interface ClinicalSummaryProps {
  encounterData: {
    summaryHtml: string
    selected: any
  } | null
  getSummaryPdfUrl: (selected: any) => string
  openPdfInNewTab: (url: string) => void
}

export function ClinicalSummary({ encounterData, getSummaryPdfUrl, openPdfInNewTab }: ClinicalSummaryProps) {
  const [loadingPdf, setLoadingPdf] = useState(false)

  if (!encounterData) return null

  function processSummaryHtml(html: string): string {
    if (!html) return ''

    // Remove duplicate nested page tags
    let clean = html
      .replace(/<!DOCTYPE html>/gi, '')
      .replace(/<body[^>]*>/gi, '')
      .replace(/<\/body>/gi, '')
      .replace(/<\/html>/gi, '')

    // Trim leading breaks, empty paragraphs, and whitespace from EMR html
    clean = clean.replace(/^(?:\s*<br\s*\/?>|\s*<p>&nbsp;<\/p>|\s*<p>\s*<\/p>|\s*<div>\s*<br\s*\/?>\s*<\/div>)+/gi, '')

    // Convert spacing divs into standard unified block spacers
    clean = clean.replace(
      /<div style=["']?line-height:\s*(200%|70%)["']?[^>]*><br><\/div>/gi,
      '<div class="clinical-line-break"></div>'
    )
    clean = clean.replace(
      /<div style=["']?line-height:\s*(200%|70%)["']?[^>]*><br\s*\/><\/div>/gi,
      '<div class="clinical-line-break"></div>'
    )

    // Standard clinical titles to isolate and wrap in block headings
    const sections = [
      'Known Allergy\\s*:',
      'Patient\\s+Complaints\\s*:',
      'History\\s+of\\s+Present\\s+illness\\s*\\(HPI\\)\\s*:',
      'Family\\s+History\\s*:',
      'Vitals\\s*:',
      'Diagnosed\\s+Problems\\s*:',
      'Plan\\s+Notes\\s*:',
      'Procedure\\s+Orders\\s*:',
      'Procedure\\s+Notes\\s*:'
    ]

    for (const section of sections) {
      const regex = new RegExp(`<b>(${section})\\s*<\\/b>`, 'gi')
      clean = clean.replace(regex, '<div class="clinical-section-title"><b>$1</b></div>')
    }

    return clean
  }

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

  return (
    <AppCard
      p={0}
      h="100%"
      style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
    >
      {/* Dynamic inline styles mapped completely through native Mantine CSS tokens */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
        .clinical-summary-html {
          color-scheme: light dark;
          font-family: var(--mantine-font-family), sans-serif !important;
          color: var(--mantine-color-text) !important;
          line-height: 1.4 !important;
          font-size: 12.5px !important;
        }

        .clinical-summary-html > *:first-child {
          margin-top: 0 !important;
          padding-top: 0 !important;
        }
        
        .clinical-summary-html table[bgcolor] {
          background-color: var(--mantine-color-gray-1) !important;
          border-left: 4px solid var(--mantine-color-primary) !important;
          width: 100% !important;
          margin-top: 8px !important;
          margin-bottom: 6px !important;
          border-collapse: separate !important;
          border-radius: 0 4px 4px 0 !important;
        }

        .clinical-summary-html table[bgcolor] td {
          padding: 4px 10px !important;
          font-size: 11px !important;
          font-weight: 800 !important;
          letter-spacing: 0.04em !important;
          text-transform: uppercase !important;
          color: var(--mantine-color-text) !important;
        }

        [data-mantine-color-scheme="dark"] .clinical-summary-html table[bgcolor] {
          background-color: rgba(255, 255, 255, 0.05) !important;
          border-left: 4px solid var(--mantine-color-primary) !important;
        }

        [data-mantine-color-scheme="dark"] .clinical-summary-html table[bgcolor] td {
          color: var(--mantine-color-dark-0) !important;
        }

        .clinical-section-title {
          display: block !important;
          margin-top: 8px !important;
          margin-bottom: 2px !important;
          font-weight: 700 !important;
          font-size: 11.5px !important;
          letter-spacing: 0.02em !important;
          text-transform: uppercase !important;
          color: var(--mantine-color-primary) !important;
        }

        [data-mantine-color-scheme="dark"] .clinical-section-title {
          color: var(--mantine-color-primary) !important;
        }

        .clinical-line-break {
          display: block !important;
          height: 4px !important;
          margin: 0 !important;
          padding: 0 !important;
        }

        .clinical-summary-html br + br {
          display: none !important;
        }

        .clinical-summary-html br {
          margin: 1px 0 !important;
        }

        .clinical-summary-html hr {
          border: none !important;
          height: 1px !important;
          background-color: var(--mantine-color-default-border) !important;
          margin: 4px 0 !important;
        }

        [data-mantine-color-scheme="dark"] .clinical-summary-html hr {
          background-color: var(--mantine-color-dark-4) !important;
        }

        .clinical-summary-html b, .clinical-summary-html strong {
          color: var(--mantine-color-text) !important;
        }

        [data-mantine-color-scheme="dark"] .clinical-summary-html b, 
        [data-mantine-color-scheme="dark"] .clinical-summary-html strong {
          color: var(--mantine-color-dark-0) !important;
        }
      `
        }}
      />

      {/* Card Header matching other cards with Open PDF button inline */}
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

        <Tooltip label="Open direct printable PDF summary" openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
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

      {/* Main Scrollable Content Area flush to the card's right border */}
      <Box flex={1} style={{ overflow: 'hidden', minHeight: 0 }}>
        <ScrollArea h="100%" type="auto">
          <Box p="md" pt="xs">
            <div
              className="clinical-summary-html"
              style={{
                color: 'var(--mantine-color-text)',
                lineHeight: 1.4
              }}
              dangerouslySetInnerHTML={{
                __html: processSummaryHtml(encounterData.summaryHtml)
              }}
            />
          </Box>
        </ScrollArea>
      </Box>
    </AppCard>
  )
}
