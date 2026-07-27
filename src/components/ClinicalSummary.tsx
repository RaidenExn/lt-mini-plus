import { useState, useMemo } from "react";
import {
  Card,
  Group,
  Text,
  Tooltip,
  Button,
  ScrollArea,
  Stack,
  Box,
  Skeleton,
} from "@mantine/core";
import { ExternalLink, FileText } from "lucide-react";
import { AppCard } from "./common/AppCard";

interface SummaryMetadataItem {
  label: string;
  value: string;
}
interface SummaryFieldItem {
  label?: string;
  content: string;
}
interface SummaryCategory {
  title: string;
  fields: SummaryFieldItem[];
}
interface ParsedClinicalSummary {
  metadata: SummaryMetadataItem[];
  categories: SummaryCategory[];
  rawFallbackHtml?: string;
  doctorSignature?: string;
}

const CATEGORY_NAMES_REGEX =
  /^(Subjective|Objective|Assessment|Plan|Examination|Diagnosis|Orders|History)\s*Notes?/i;
const SIGNATURE_REGEX =
  /(Doctor\s*Signature|Authorized\s*Signature|Treating\s*Physician|Signature\s*:)/i;
const RAW_SIGNATURE_LINE_REGEX =
  /^(Dr\.?\s+[A-Za-z\s.]+|Consultant|Specialist|Physician|Surgeon|Signature\s*:)/i;

function parseEmrSummaryHtml(htmlString: string): ParsedClinicalSummary {
  if (!htmlString) return { metadata: [], categories: [] };
  try {
    const doc = new DOMParser().parseFromString(htmlString, "text/html");
    const metadata: SummaryMetadataItem[] = [];
    const tables = Array.from(doc.querySelectorAll("table"));

    for (const tbl of tables) {
      if (
        tbl.textContent?.includes("Patient Name") ||
        tbl.textContent?.includes("MPI")
      ) {
        const tds = Array.from(tbl.querySelectorAll("td"));
        for (let i = 0; i < tds.length; i++) {
          const bTag = tds[i].querySelector("b, strong")?.textContent?.trim();
          if (bTag && i + 1 < tds.length) {
            const cleanLabel = bTag.replace(/:$/, "").trim();
            let val = tds[i + 1].textContent?.trim() || "";
            if (val.startsWith(":")) val = val.substring(1).trim();
            if (!cleanLabel.toUpperCase().includes("PRINTED")) {
              metadata.push({
                label: cleanLabel,
                value: val.replace(/^&nbsp;/g, "").trim(),
              });
            }
            i++;
          }
        }
        break;
      }
    }

    let doctorSignature = "";
    for (let i = tables.length - 1; i >= 0; i--) {
      const tbl = tables[i];
      const tText = tbl.textContent?.trim() || "";
      if (
        tText.includes("Signature") ||
        tText.includes("Dr.") ||
        tText.includes("Doctor") ||
        tText.includes("Consultant") ||
        tbl.getAttribute("align") === "right"
      ) {
        const htmlInner = tbl.innerHTML
          .replace(/<br\s*\/?>/gi, "\n")
          .replace(/<\/p>/gi, "\n")
          .replace(/<\/tr>/gi, "\n")
          .replace(/<\/td>/gi, "\n");
        const plainText =
          new DOMParser().parseFromString(htmlInner, "text/html").body
            .textContent || "";
        doctorSignature = plainText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
          .join("\n");
        break;
      }
    }

    const categories: SummaryCategory[] = [];
    const catTables = tables.filter(
      (t) =>
        t.getAttribute("bgcolor") ||
        t.getAttribute("style")?.includes("background") ||
        t.textContent?.includes("Notes"),
    );

    if (catTables.length > 0) {
      const bodyHtml = doc.body.innerHTML;
      const catMatches: Array<{ title: string; index: number }> = [];
      const catRegex =
        /<table[^>]*bgcolor=["']?[^"'>]+["']?[^>]*>[\s\S]*?<b>\s*([^<]+)\s*<\/b>[\s\S]*?<\/table>/gi;
      let match: RegExpExecArray | null;

      while ((match = catRegex.exec(bodyHtml)) !== null) {
        catMatches.push({
          title: match[1].replace(/&nbsp;/g, " ").trim(),
          index: match.index + match[0].length,
        });
      }

      for (let idx = 0; idx < catMatches.length; idx++) {
        const current = catMatches[idx];
        const nextIndex =
          idx + 1 < catMatches.length
            ? catMatches[idx + 1].index
            : bodyHtml.length;
        const blockHtml = bodyHtml.substring(current.index, nextIndex);

        const fields: SummaryFieldItem[] = [];
        const fieldParts = blockHtml.split(/<b>\s*([^:<]+?)\s*:\s*<\/b>/gi);

        if (fieldParts.length > 1) {
          for (let fIdx = 1; fIdx < fieldParts.length; fIdx += 2) {
            const fieldLabel = fieldParts[fIdx].trim();
            let rawContent = (fieldParts[fIdx + 1] || "")
              .replace(/<div style=["']?line-height:[^"'>]+["']?>/gi, "")
              .replace(/<\/div>/gi, "")
              .replace(/<br\s*\/?>/gi, "\n")
              .replace(
                /<table[\s\S]*?<\/table>/gi,
                (tbl) =>
                  new DOMParser().parseFromString(tbl, "text/html").body
                    .textContent || "",
              );

            let cleanContent =
              new DOMParser()
                .parseFromString(rawContent, "text/html")
                .body.textContent?.replace(/\n\s*\n/g, "\n")
                .trim() || "";
            cleanContent = cleanContent
              .split("\n")
              .filter((l) => {
                const line = l.trim();
                if (!line) return false;
                if (CATEGORY_NAMES_REGEX.test(line)) return false;
                if (SIGNATURE_REGEX.test(line)) return false;
                if (RAW_SIGNATURE_LINE_REGEX.test(line)) return false;
                return true;
              })
              .join("\n")
              .trim();
            if (cleanContent)
              fields.push({ label: fieldLabel, content: cleanContent });
          }
        } else {
          let cleanContent =
            new DOMParser()
              .parseFromString(blockHtml, "text/html")
              .body.textContent?.replace(/\n\s*\n/g, "\n")
              .trim() || "";
          cleanContent = cleanContent
            .split("\n")
            .filter((l) => {
              const line = l.trim();
              if (!line) return false;
              if (CATEGORY_NAMES_REGEX.test(line)) return false;
              if (SIGNATURE_REGEX.test(line)) return false;
              if (RAW_SIGNATURE_LINE_REGEX.test(line)) return false;
              return true;
            })
            .join("\n")
            .trim();
          if (cleanContent) fields.push({ content: cleanContent });
        }

        if (fields.length > 0)
          categories.push({ title: current.title, fields });
      }
    }

    return {
      metadata,
      categories,
      doctorSignature,
      rawFallbackHtml: categories.length === 0 ? htmlString : undefined,
    };
  } catch (err) {
    return { metadata: [], categories: [], rawFallbackHtml: htmlString };
  }
}

function parseSignatureDetails(rawSig?: string, fallbackDoctor?: string) {
  if (rawSig) {
    const lines = rawSig
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length >= 2) {
      return { name: lines[0], role: lines.slice(1).join(" ") };
    }

    const text = lines[0] || "";
    const roleRegex =
      /(Consultant|Specialist|Physician|Surgeon|Officer|Doctor|HOD|Registrar|Practitioner|Dentist|Pediatrician|Cardiologist|Gynecologist|Orthopedic|Neurologist|Dermatologist|Psychiatrist|Anesthetist|Radiologist|Pathologist|Ophthalmologist|ENT|Urologist|Oncologist|Nephrologist|Gastroenterologist)/i;
    const roleMatch = text.match(roleRegex);
    if (roleMatch) {
      const roleIndex = text.indexOf(roleMatch[0]);
      const name = text.substring(0, roleIndex).trim();
      const role = text.substring(roleIndex).trim();
      if (name) return { name, role };
    }

    if (fallbackDoctor && text.includes(fallbackDoctor)) {
      const name = fallbackDoctor.startsWith("Dr")
        ? fallbackDoctor
        : `Dr. ${fallbackDoctor}`;
      const role = text.replace(fallbackDoctor, "").trim();
      return { name, role };
    }

    return { name: text, role: "" };
  }

  if (fallbackDoctor) {
    return {
      name: fallbackDoctor.startsWith("Dr")
        ? fallbackDoctor
        : `Dr. ${fallbackDoctor}`,
      role: "Consultant",
    };
  }

  return null;
}

interface ClinicalSummaryProps {
  encounterData: { summaryHtml: string; selected: any } | null;
  getSummaryPdfUrl: (selected: any) => string;
  openPdfInNewTab: (url: string) => void;
}

export function ClinicalSummary({
  encounterData,
  getSummaryPdfUrl,
  openPdfInNewTab,
}: ClinicalSummaryProps) {
  const [loadingPdf, setLoadingPdf] = useState(false);
  const parsed = useMemo(
    () => parseEmrSummaryHtml(encounterData?.summaryHtml || ""),
    [encounterData?.summaryHtml],
  );

  if (!encounterData) return null;

  const doctorName =
    parsed.metadata.find((m) => m.label.toUpperCase().includes("DOCTOR"))
      ?.value || "";
  const sigDetails = parseSignatureDetails(parsed.doctorSignature, doctorName);

  const handleOpenPdf = async () => {
    if (!encounterData?.selected) return;
    setLoadingPdf(true);
    try {
      const url = getSummaryPdfUrl(encounterData.selected);
      if (url) openPdfInNewTab(url);
    } finally {
      setLoadingPdf(false);
    }
  };

  return (
    <AppCard style={{ overflow: "hidden" }}>
      <Card.Section withBorder inheritPadding py="xs">
        <Group justify="space-between">
          <Group gap="xs">
            <FileText size={14} color="orange" />
            <Text fz="xs" fw={800}>
              CLINICAL SUMMARY
            </Text>
          </Group>
          <Tooltip
            label="Open direct printable PDF summary from remote EHR"
            openDelay={0}
            closeDelay={0}
            withinPortal
            zIndex={3000}
          >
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
      </Card.Section>

      <Box flex={1} style={{ overflow: "hidden", minHeight: 0 }}>
        {!encounterData?.summaryHtml ? (
          <ScrollArea h="100%" type="auto">
            <Stack gap="md" p="md">
              <Group gap="md" align="center" wrap="wrap">
                <Skeleton h={18} w={160} radius="xs" />
                <Skeleton h={18} w={130} radius="xs" />
                <Skeleton h={18} w={110} radius="xs" />
                <Skeleton h={18} w={140} radius="xs" />
              </Group>
              <Stack gap="xs" pl="xs" mt="xs">
                <Skeleton h={14} w="28%" radius="xs" />
                <Skeleton h={12} w="88%" radius="xs" />
                <Skeleton h={12} w="72%" radius="xs" />
                <Skeleton h={14} w="22%" radius="xs" mt="sm" />
                <Skeleton h={12} w="92%" radius="xs" />
                <Skeleton h={12} w="84%" radius="xs" />
                <Skeleton h={12} w="65%" radius="xs" />
              </Stack>
            </Stack>
          </ScrollArea>
        ) : (
          <ScrollArea h="100%" type="auto">
            <Stack gap="md" p="md">
              {parsed.metadata.length > 0 && (
                <Group gap="md" align="flex-start" wrap="wrap">
                  {parsed.metadata.map((item, idx) => {
                    const isNameOrDoctor =
                      item.label.toUpperCase().includes("NAME") ||
                      item.label.toUpperCase().includes("DOCTOR") ||
                      item.label.toUpperCase().includes("DEPT");
                    return (
                      <Box
                        key={idx}
                        style={{
                          flex: isNameOrDoctor ? "1 1 240px" : "0 1 120px",
                          minWidth: isNameOrDoctor ? "220px" : "110px",
                        }}
                      >
                        <Text
                          size="8px"
                          c="dimmed"
                          fw={700}
                          tt="uppercase"
                          lts="0.04em"
                        >
                          {item.label}
                        </Text>
                        <Text
                          fz="xs"
                          fw={700}
                          lh={1.3}
                          style={{ wordBreak: "break-word" }}
                        >
                          {item.value || "-"}
                        </Text>
                      </Box>
                    );
                  })}
                </Group>
              )}

              {parsed.categories.length > 0 ? (
                parsed.categories.map((cat, catIdx) => (
                  <Box key={catIdx}>
                    <Group gap="xs" align="center" mb={6}>
                      <Box
                        style={{
                          width: "3px",
                          height: "14px",
                          backgroundColor: "#f59f00",
                          borderRadius: "2px",
                        }}
                      />
                      <Text
                        fz="xs"
                        fw={800}
                        tt="uppercase"
                        c="orange"
                        lts="0.04em"
                      >
                        {cat.title}
                      </Text>
                    </Group>
                    <Stack gap="xs" pl="sm">
                      {cat.fields.map((field, fieldIdx) => (
                        <Box key={fieldIdx}>
                          {field.label && (
                            <Text
                              fz={10}
                              fw={700}
                              c="dimmed"
                              tt="uppercase"
                              mb={1}
                            >
                              {field.label}
                            </Text>
                          )}
                          <Text
                            fz="xs"
                            style={{
                              whiteSpace: "pre-wrap",
                              lineHeight: 1.45,
                              wordBreak: "break-word",
                            }}
                          >
                            {field.content}
                          </Text>
                        </Box>
                      ))}
                    </Stack>
                  </Box>
                ))
              ) : parsed.rawFallbackHtml ? (
                <Box
                  style={{ lineHeight: 1.45, fontSize: "12px" }}
                  dangerouslySetInnerHTML={{ __html: parsed.rawFallbackHtml }}
                />
              ) : (
                <Text fz="xs" c="dimmed" ta="center" py="md">
                  No clinical summary recorded.
                </Text>
              )}

              {sigDetails && (
                <Group justify="flex-end" mt="lg" pb="xs">
                  <Stack
                    gap={2}
                    align="flex-end"
                    style={{
                      borderTop: "1px solid var(--mantine-color-border)",
                      paddingTop: "6px",
                      minWidth: "180px",
                    }}
                  >
                    <Text
                      fz="xs"
                      fw={800}
                      ta="right"
                      style={{ wordBreak: "break-word" }}
                    >
                      {sigDetails.name}
                    </Text>
                    {sigDetails.role && (
                      <Text
                        fz="xs"
                        c="dimmed"
                        ta="right"
                        style={{ wordBreak: "break-word" }}
                      >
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
  );
}
