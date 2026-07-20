import {
  Stack,
  Group,
  Text,
  Tooltip,
  Button,
  Box,
  ScrollArea,
} from "@mantine/core";
import { FileText, ExternalLink } from "lucide-react";

interface ClinicalSummaryProps {
  encounterData: {
    summaryHtml: string;
    selected: any;
  } | null;
  getSummaryPdfUrl: (selected: any) => string;
  openPdfInNewTab: (url: string) => void;
}

export function ClinicalSummary({
  encounterData,
  getSummaryPdfUrl,
  openPdfInNewTab,
}: ClinicalSummaryProps) {
  if (!encounterData) return null;

  function processSummaryHtml(html: string): string {
    if (!html) return "";

    // Remove duplicate nested page tags
    let clean = html
      .replace(/<!DOCTYPE html>/gi, "")
      .replace(/<body[^>]*>/gi, "")
      .replace(/<\/body>/gi, "")
      .replace(/<\/html>/gi, "");

    // Convert spacing divs into standard unified block spacers
    clean = clean.replace(
      /<div style=["']?line-height:\s*(200%|70%)["']?[^>]*><br><\/div>/gi,
      '<div class="clinical-line-break"></div>',
    );
    clean = clean.replace(
      /<div style=["']?line-height:\s*(200%|70%)["']?[^>]*><br\s*\/><\/div>/gi,
      '<div class="clinical-line-break"></div>',
    );

    // Standard clinical titles to isolate and wrap in block headings
    const sections = [
      "Known Allergy\\s*:",
      "Patient\\s+Complaints\\s*:",
      "History\\s+of\\s+Present\\s+illness\\s*\\(HPI\\)\\s*:",
      "Family\\s+History\\s*:",
      "Vitals\\s*:",
      "Diagnosed\\s+Problems\\s*:",
      "Plan\\s+Notes\\s*:",
      "Procedure\\s+Orders\\s*:",
      "Procedure\\s+Notes\\s*:",
    ];

    for (const section of sections) {
      const regex = new RegExp(`<b>(${section})\\s*<\\/b>`, "gi");
      clean = clean.replace(
        regex,
        '<div class="clinical-section-title"><b>$1</b></div>',
      );
    }

    return clean;
  }

  return (
    <Stack gap={0} flex={1} h="100%">
      {/* Dynamic inline styles mapped completely through native Mantine CSS tokens */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
        .clinical-summary-html {
          color-scheme: light dark;
          font-family: var(--mantine-font-family), sans-serif !important;
          color: var(--mantine-color-text) !important;
          line-height: 1.5 !important;
          font-size: 12.5px !important;
        }
        
        .clinical-summary-html table[bgcolor] {
          background-color: var(--mantine-color-gray-1, #f1f3f5) !important;
          border-left: 4px solid var(--mantine-color-orange-filled, #e8590c) !important;
          width: 100% !important;
          margin-top: 14px !important;
          margin-bottom: 8px !important;
          border-collapse: separate !important;
          border-radius: 0 4px 4px 0 !important;
        }

        .clinical-summary-html table[bgcolor] td {
          padding: 6px 12px !important;
          font-size: 11px !important;
          font-weight: 800 !important;
          letter-spacing: 0.04em !important;
          text-transform: uppercase !important;
          color: var(--mantine-color-text) !important;
        }

        [data-mantine-color-scheme="dark"] .clinical-summary-html table[bgcolor] {
          background-color: rgba(255, 255, 255, 0.05) !important;
          border-left: 4px solid var(--mantine-color-orange-5, #f08c3a) !important;
        }

        [data-mantine-color-scheme="dark"] .clinical-summary-html table[bgcolor] td {
          color: var(--mantine-color-dark-0, #c1c2c5) !important;
        }

        .clinical-section-title {
          display: block !important;
          margin-top: 10px !important;
          margin-bottom: 4px !important;
          font-weight: 700 !important;
          font-size: 11.5px !important;
          letter-spacing: 0.02em !important;
          text-transform: uppercase !important;
          color: var(--mantine-color-orange-filled, #e8590c) !important;
        }

        [data-mantine-color-scheme="dark"] .clinical-section-title {
          color: var(--mantine-color-orange-4, #ff922b) !important;
        }

        .clinical-line-break {
          display: block !important;
          height: 6px !important;
          margin: 0 !important;
          padding: 0 !important;
        }

        .clinical-summary-html br + br {
          display: none !important;
        }

        .clinical-summary-html br {
          margin: 2px 0 !important;
        }

        .clinical-summary-html hr {
          border: none !important;
          height: 1px !important;
          background-color: var(--mantine-color-default-border, #dee2e6) !important;
          margin: 10px 0 !important;
        }

        [data-mantine-color-scheme="dark"] .clinical-summary-html hr {
          background-color: var(--mantine-color-dark-4, #373a40) !important;
        }

        .clinical-summary-html b, .clinical-summary-html strong {
          color: var(--mantine-color-text) !important;
        }

        [data-mantine-color-scheme="dark"] .clinical-summary-html b, 
        [data-mantine-color-scheme="dark"] .clinical-summary-html strong {
          color: var(--mantine-color-dark-0, #c1c2c5) !important;
        }
      `,
        }}
      />

      <Group
        px="md"
        py="xs"
        bd="1px solid var(--mantine-color-border)"
        bg="var(--mantine-color-default-hover)"
        justify="space-between"
        align="center"
      >
        <Group gap="xs">
          <FileText size={14} color="orange" />
          <Text size="xs" fw={800}>
            CLINICAL SUMMARY DOCUMENT
          </Text>
        </Group>
        <Tooltip
          label="Open direct printable PDF summary"
          openDelay={0}
          closeDelay={0}
        >
          <Button
            size="xxs"
            variant="outline"
            color="orange"
            leftSection={<ExternalLink size={11} />}
            onClick={() => {
              const url = getSummaryPdfUrl(encounterData.selected);
              openPdfInNewTab(url);
            }}
            fz={10}
            h={22}
            px={8}
          >
            Open PDF
          </Button>
        </Tooltip>
      </Group>

      <Box flex={1} style={{ overflow: "hidden" }}>
        <ScrollArea h="100%" p="md">
          <div
            className="clinical-summary-html"
            style={{
              color: "var(--mantine-color-text)",
              lineHeight: 1.5,
            }}
            dangerouslySetInnerHTML={{
              __html: processSummaryHtml(encounterData.summaryHtml),
            }}
          />
        </ScrollArea>
      </Box>
    </Stack>
  );
}
