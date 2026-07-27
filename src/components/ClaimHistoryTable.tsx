import React, { useState, useEffect } from "react";
import {
  Table,
  Text,
  Group,
  ActionIcon,
  Badge,
  Box,
  Stack,
} from "@mantine/core";
import { ChevronRight, ChevronDown } from "lucide-react";
import { AppCard } from "./common/AppCard";
import { fmtCurrency } from "../utils/formatters";
import { useClaimHistory } from "../hooks/useClaimHistory";

export interface ClaimHistoryChildItem {
  codeTypeName?: string;
  code_type_name?: string;
  code?: string;
  itemName?: string;
  item_name?: string;
  denialCode?: string;
  claim_denial_desc?: string;
  refusal_for_auth_reason?: string;
  conf_payer_payable?: number | string;
  auth_payer_payable?: number | string;
  ra_payer_credit?: number | string;
  ra_claim_comment?: string;
  remarks?: string;
  comments?: string;
  [key: string]: any;
}

export interface ClaimHistoryItem {
  file_id?: string | number;
  file_name?: string;
  ra_file_name?: string;
  transact_date?: string;
  ra_id_payer?: string;
  idPayer?: string;
  payment_ref?: string;
  conf_payer_payable?: number | string;
  auth_payer_payable?: number | string;
  ra_payer_credit?: number | string;
  ra_claim_comment?: string;
  remarks?: string;
  resubmission_type?: string;
  resubmission_reason?: string;
  resubmissionReason?: string;
  children?: ClaimHistoryChildItem[];
  [key: string]: any;
}

interface ClaimHistoryTableProps {
  claimHistory?: ClaimHistoryItem[];
}

const SUBMISSION_COLUMNS = [
  { label: "Code", width: "18%" },
  { label: "Description", width: "64%" },
  { label: "Rate Card", align: "right" as const, width: "9%" },
  { label: "Claimed", align: "right" as const, width: "9%" },
];

const REMITTANCE_COLUMNS = [
  { label: "Code", width: "18%" },
  { label: "Description", width: "42%" },
  { label: "Denial Code", width: "12%" },
  { label: "Rate Card", align: "right" as const, width: "9%" },
  { label: "Claimed", align: "right" as const, width: "9%" },
  { label: "RA Amount", align: "right" as const, width: "10%" },
];

const getOrdinalPrefix = (n: number): string => {
  if (n <= 1) return "";
  if (n === 2) return "2nd ";
  if (n === 3) return "3rd ";
  return `${n}th `;
};

export function ClaimHistoryTable({
  claimHistory = [],
}: ClaimHistoryTableProps) {
  const [expandedFiles, setExpandedFiles] = useState<Record<string, boolean>>(
    {},
  );

  // Initialize expanded state on claimHistory load, expanding the last file by default
  useEffect(() => {
    if (claimHistory && claimHistory.length > 0) {
      const lastRow = claimHistory[claimHistory.length - 1];
      const lastKey = lastRow.file_id
        ? String(lastRow.file_id)
        : `idx-${claimHistory.length - 1}`;
      setExpandedFiles({ [lastKey]: true });
    } else {
      setExpandedFiles({});
    }
  }, [claimHistory]);

  const toggleFile = (fileKey: string) => {
    setExpandedFiles((prev) => {
      const isCurrentlyExpanded = Boolean(prev[fileKey]);
      return {
        ...prev,
        [fileKey]: !isCurrentlyExpanded,
      };
    });
  };

  const { processedHistory, isEmpty } = useClaimHistory(claimHistory);

  return (
    <AppCard p="md">
      <Group justify="space-between" mb="md">
        <Group gap="xs">
          <Text fw={700} fz="xs" style={{ letterSpacing: "0.5px" }}>
            CLAIM HISTORY DETAILS
          </Text>
          {claimHistory?.length > 0 && (
            <Badge size="xs" variant="light">
              {claimHistory.length}
            </Badge>
          )}
        </Group>
      </Group>

      {isEmpty ? (
        <Box p="xl" style={{ textAlign: "center" }}>
          <Text c="dimmed" fz="xs">
            No Claim History records found.
          </Text>
        </Box>
      ) : (
        <Stack gap="sm">
          {processedHistory.map(
            (
              {
                row,
                fileName,
                transactDate,
                fileComment,
                hasRaRemarks,
                children,
                isRemittance,
                badgeLabel,
                badgeColor,
                fileRateCardTotal,
                fileClaimedTotal,
                fileRaTotal,
              },
              idx,
            ) => {
              const fileKey = row.file_id ? String(row.file_id) : `idx-${idx}`;
              const isExpanded = Boolean(expandedFiles[fileKey]);
              const activeColumns = isRemittance
                ? REMITTANCE_COLUMNS
                : SUBMISSION_COLUMNS;

              return (
                <AppCard key={fileKey} p={0} style={{ overflow: "hidden" }}>
                  {/* File Header Banner */}
                  <Box
                    p="xs"
                    onClick={() => toggleFile(fileKey)}
                    style={{
                      cursor: "pointer",
                      backgroundColor: "var(--mantine-color-default-hover)",
                      userSelect: "none",
                    }}
                  >
                    <Group
                      justify="space-between"
                      align="center"
                      wrap="nowrap"
                      gap="xs"
                    >
                      {/* Left Header Info Grid with Uniform Fixed Column Widths */}
                      <Group
                        gap="xs"
                        wrap="nowrap"
                        align="center"
                        style={{ flex: 1, minWidth: 0 }}
                      >
                        {/* 1. Accordion Chevron (Width: 24px) */}
                        <ActionIcon
                          size="xs"
                          variant="subtle"
                          color="orange"
                          style={{ flexShrink: 0 }}
                        >
                          {isExpanded ? (
                            <ChevronDown size={14} />
                          ) : (
                            <ChevronRight size={14} />
                          )}
                        </ActionIcon>

                        {/* 2. Mode Badge Column (Fixed Width Slot: 165px, Left-Aligned Natural-Width Badge) */}
                        <Box
                          style={{
                            width: 165,
                            flexShrink: 0,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "flex-start",
                          }}
                        >
                          <Badge
                            size="xs"
                            variant="light"
                            color={badgeColor}
                            style={{ flexShrink: 0 }}
                          >
                            {badgeLabel}
                          </Badge>
                        </Box>

                        {/* 3. Transact Date Column (Fixed Width: 135px) */}
                        <Box style={{ width: 135, flexShrink: 0 }}>
                          <Text size="xs" fw={700}>
                            {transactDate !== "-" ? transactDate : ""}
                          </Text>
                        </Box>

                        {/* Separator Pipe */}
                        <Text
                          size="xs"
                          fw={600}
                          c="dimmed"
                          style={{ flexShrink: 0 }}
                        >
                          |
                        </Text>

                        {/* 4. File Name Column (Flexible width) */}
                        <Text
                          size="xs"
                          fw={700}
                          truncate
                          style={{ flex: 1, minWidth: 0 }}
                        >
                          {fileName}
                        </Text>

                        {/* 5. Items Count Badge Column */}
                        {children.length > 0 && (
                          <Badge
                            size="xs"
                            variant="outline"
                            color="orange"
                            style={{ flexShrink: 0 }}
                          >
                            {children.length}{" "}
                            {children.length === 1 ? "item" : "items"}
                          </Badge>
                        )}
                      </Group>

                      {/* Right Financial Totals Grid with Uniform Fixed Column Widths */}
                      <Group gap={0} wrap="nowrap" style={{ flexShrink: 0 }}>
                        {/* Rate Card Column (Width: 140px) */}
                        <Box style={{ width: 140, textAlign: "right" }}>
                          <Group gap={4} justify="flex-end" wrap="nowrap">
                            <Text size="xs" c="dimmed" fw={600}>
                              Rate Card:
                            </Text>
                            <Text size="xs" fw={700}>
                              {fmtCurrency(fileRateCardTotal)}
                            </Text>
                          </Group>
                        </Box>

                        {/* Claimed Column (Width: 140px) */}
                        <Box style={{ width: 140, textAlign: "right" }}>
                          <Group gap={4} justify="flex-end" wrap="nowrap">
                            <Text size="xs" c="dimmed" fw={600}>
                              Claimed:
                            </Text>
                            <Text size="xs" fw={700}>
                              {fmtCurrency(fileClaimedTotal)}
                            </Text>
                          </Group>
                        </Box>

                        {/* RA Amount Column (Width: 150px) */}
                        <Box style={{ width: 150, textAlign: "right" }}>
                          {isRemittance ? (
                            <Group gap={4} justify="flex-end" wrap="nowrap">
                              <Text size="xs" c="dimmed" fw={600}>
                                RA Amount:
                              </Text>
                              <Text
                                size="xs"
                                fw={700}
                                c={
                                  fileRaTotal !== null && fileRaTotal > 0
                                    ? fileRaTotal >= fileClaimedTotal
                                      ? "green"
                                      : "orange"
                                    : "red"
                                }
                              >
                                {fileRaTotal !== null
                                  ? fmtCurrency(fileRaTotal)
                                  : fmtCurrency(0)}
                              </Text>
                            </Group>
                          ) : (
                            /* Fixed-width placeholder locks Rate Card and Claimed in exact alignment across all cards */
                            <Box style={{ width: 150 }} />
                          )}
                        </Box>
                      </Group>
                    </Group>
                  </Box>

                  {/* Expanded File Section - Dedicated Contextual Table */}
                  {isExpanded && (
                    <Box
                      style={{
                        borderTop: "1px solid var(--mantine-color-border)",
                      }}
                    >
                      <Table
                        highlightOnHover
                        withColumnBorders
                        fz="xs"
                        style={{ width: "100%" }}
                      >
                        <Table.Thead>
                          <Table.Tr
                            style={{
                              backgroundColor: "var(--mantine-color-body)",
                            }}
                          >
                            {activeColumns.map((col, cIdx) => (
                              <Table.Th
                                key={cIdx}
                                style={{
                                  fontSize: "var(--mantine-font-size-xs)",
                                  fontWeight: 700,
                                  width: col.width,
                                  textAlign: col.align || "left",
                                }}
                              >
                                {col.label}
                              </Table.Th>
                            ))}
                          </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                          {children.length === 0 ? (
                            <Table.Tr>
                              <Table.Td colSpan={activeColumns.length}>
                                <Text size="xs" c="dimmed" ta="center" py="xs">
                                  No activity items recorded under this file.
                                </Text>
                              </Table.Td>
                            </Table.Tr>
                          ) : (
                            children.map((child, cIdx) => {
                              const code = child.code || "-";
                              const desc =
                                child.itemName || child.item_name || "-";
                              const denialCode = child.denialCode || "-";

                              return (
                                <Table.Tr
                                  key={`child-${cIdx}`}
                                  style={{
                                    backgroundColor:
                                      "var(--mantine-color-body)",
                                  }}
                                >
                                  <Table.Td style={{ paddingLeft: 12 }}>
                                    <Text
                                      size="xs"
                                      fw={400}
                                      style={{
                                        fontFamily:
                                          "var(--mantine-font-family-monospace)",
                                      }}
                                    >
                                      {code}
                                    </Text>
                                  </Table.Td>

                                  <Table.Td
                                    style={{
                                      wordBreak: "break-word",
                                      whiteSpace: "normal",
                                    }}
                                  >
                                    <Text
                                      size="xs"
                                      fw={400}
                                      style={{
                                        wordBreak: "break-word",
                                        whiteSpace: "normal",
                                      }}
                                    >
                                      {desc}
                                    </Text>
                                  </Table.Td>

                                  {/* Denial Code Column - Only rendered for Remittance files */}
                                  {isRemittance && (
                                    <Table.Td>
                                      {denialCode !== "-" ? (
                                        <Badge
                                          size="xs"
                                          variant="light"
                                          color="red"
                                        >
                                          {denialCode}
                                        </Badge>
                                      ) : (
                                        <Text size="xs" c="dimmed">
                                          -
                                        </Text>
                                      )}
                                    </Table.Td>
                                  )}

                                  <Table.Td ta="right">
                                    <Text size="xs" fw={400}>
                                      {fmtCurrency(child.conf_payer_payable)}
                                    </Text>
                                  </Table.Td>

                                  <Table.Td ta="right">
                                    <Text size="xs" fw={400}>
                                      {fmtCurrency(
                                        child.auth_payer_payable ||
                                          child.conf_payer_payable,
                                      )}
                                    </Text>
                                  </Table.Td>

                                  {/* RA Amount Column - Only rendered for Remittance files */}
                                  {isRemittance && (
                                    <Table.Td ta="right">
                                      <Text
                                        size="xs"
                                        fw={400}
                                        c={
                                          child.ra_payer_credit &&
                                          parseFloat(
                                            String(child.ra_payer_credit),
                                          ) > 0
                                            ? parseFloat(
                                                String(child.ra_payer_credit),
                                              ) >=
                                              parseFloat(
                                                String(
                                                  child.auth_payer_payable ||
                                                    child.conf_payer_payable ||
                                                    0,
                                                ),
                                              )
                                              ? "green"
                                              : "orange"
                                            : "dimmed"
                                        }
                                      >
                                        {child.ra_payer_credit !== null &&
                                        child.ra_payer_credit !== undefined
                                          ? fmtCurrency(child.ra_payer_credit)
                                          : fmtCurrency(0)}
                                      </Text>
                                    </Table.Td>
                                  )}
                                </Table.Tr>
                              );
                            })
                          )}
                        </Table.Tbody>
                      </Table>

                      {/* Seamless Full-Width RA Remarks Footer - Only for Remittance files */}
                      {isRemittance && hasRaRemarks && (
                        <Box
                          p="xs"
                          style={{
                            borderTop: "1px solid var(--mantine-color-border)",
                            backgroundColor: "var(--mantine-color-body)",
                          }}
                        >
                          <Group
                            gap="xs"
                            align="flex-start"
                            wrap="nowrap"
                            px="xs"
                          >
                            <Text
                              size="xs"
                              fw={700}
                              c="dimmed"
                              style={{ flexShrink: 0 }}
                            >
                              RA Remarks:
                            </Text>
                            <Text
                              size="xs"
                              style={{
                                wordBreak: "break-word",
                                whiteSpace: "pre-wrap",
                                flex: 1,
                                lineHeight: 1.45,
                              }}
                            >
                              {fileComment}
                            </Text>
                          </Group>
                        </Box>
                      )}
                    </Box>
                  )}
                </AppCard>
              );
            },
          )}
        </Stack>
      )}
    </AppCard>
  );
}
