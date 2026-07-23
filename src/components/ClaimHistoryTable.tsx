import React, { useState } from "react";
import {
  Table,
  Text,
  Card,
  Group,
  Tooltip,
  ActionIcon,
} from "@mantine/core";
import { History, ChevronRight, ChevronDown } from "lucide-react";

export interface ClaimHistoryItem {
  file_id?: string | number;
  file_name?: string;
  transact_date?: string;
  ra_id_payer?: string;
  idPayer?: string;
  payment_ref?: string;
  conf_payer_payable?: number | string;
  auth_payer_payable?: number | string;
  ra_claim_comment?: string;
  remarks?: string;
  children?: {
    codeTypeName?: string;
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
    comments?: string;
  }[];
  [key: string]: any;
}

interface ClaimHistoryTableProps {
  claimHistory?: ClaimHistoryItem[];
}

const formatAmount = (val: any): string => {
  if (val === null || val === undefined || val === "") return "-";
  const parsed = parseFloat(val);
  return isNaN(parsed) ? String(val) : parsed.toFixed(2);
};

export function ClaimHistoryTable({ claimHistory = [] }: ClaimHistoryTableProps) {
  const [expandedFiles, setExpandedFiles] = useState<Record<string, boolean>>({});

  const toggleFile = (fileKey: string) => {
    setExpandedFiles((prev) => ({
      ...prev,
      [fileKey]: !prev[fileKey],
    }));
  };

  if (!claimHistory || claimHistory.length === 0) {
    return (
      <Card withBorder radius="md" p="sm" mt="md">
        <Group gap="xs" mb="xs" pb="xs" style={{ borderBottom: "1px solid var(--mantine-color-border)" }}>
          <History size={14} color="gray" />
          <Text size="xs" fw={800}>
            CLAIM HISTORY DETAILS
          </Text>
        </Group>
        <Text size="xs" c="dimmed">
          No Claim History records found.
        </Text>
      </Card>
    );
  }

  const headerBgStyle = { backgroundColor: "var(--mantine-color-orange-light)" };

  return (
    <Card withBorder radius="md" p="sm" mt="md">
      <Group gap="xs" mb="xs" pb="xs" style={{ borderBottom: "1px solid var(--mantine-color-border)" }}>
        <History size={14} color="gray" />
        <Text size="xs" fw={800}>
          CLAIM HISTORY DETAILS ({claimHistory.length})
        </Text>
      </Group>

      <Table.ScrollContainer minWidth={900}>
        <Table verticalSpacing="xs" highlightOnHover fz="xs" withColumnBorders>
          <Table.Thead
            style={{
              backgroundColor: "var(--mantine-color-default-hover)",
              borderBottom: "1px solid var(--mantine-color-border)",
            }}
          >
            <Table.Tr>
              <Table.Th style={{ minWidth: 200, fontWeight: 800 }}>File Name</Table.Th>
              <Table.Th style={{ width: 140, fontWeight: 800 }}>Code</Table.Th>
              <Table.Th style={{ minWidth: 180, fontWeight: 800 }}>Description</Table.Th>
              <Table.Th style={{ fontWeight: 800 }}>Payment Ref #</Table.Th>
              <Table.Th style={{ fontWeight: 800 }}>Denial Code</Table.Th>
              <Table.Th ta="right" style={{ fontWeight: 800 }}>Rate Card</Table.Th>
              <Table.Th ta="right" style={{ fontWeight: 800 }}>Claimed</Table.Th>
              <Table.Th ta="right" style={{ fontWeight: 800 }}>RA Amount</Table.Th>
              <Table.Th style={{ minWidth: 220, fontWeight: 800 }}>RA Remarks</Table.Th>
            </Table.Tr>
          </Table.Thead>

          <Table.Tbody>
            {claimHistory.map((row, idx) => {
              const fileKey = row.file_id ? String(row.file_id) : `idx-${idx}`;
              // Only expand the very last row by default
              const isLastFile = idx === claimHistory.length - 1;
              const isExpanded = expandedFiles[fileKey] ?? isLastFile;
              const children = row.children || [];

              const fileRateCardTotal = children.reduce(
                (sum, c) => sum + (parseFloat(String(c.conf_payer_payable)) || 0),
                0
              );
              const fileClaimedTotal = children.reduce(
                (sum, c) => sum + (parseFloat(String(c.auth_payer_payable || c.conf_payer_payable)) || 0),
                0
              );

              const hasRaCredits = children.some(
                (c) => c.ra_payer_credit !== null && c.ra_payer_credit !== undefined
              );
              const fileRaTotal = hasRaCredits
                ? children.reduce((sum, c) => sum + (parseFloat(String(c.ra_payer_credit)) || 0), 0)
                : null;

              const fileName = row.file_name || "Manual";
              const transactDate = row.transact_date || "-";
              const payerId = row.ra_id_payer || row.idPayer || "-";
              const payRef = row.payment_ref || "-";
              const fileComment = row.ra_claim_comment || row.remarks || "-";

              const remarksRowSpan = isExpanded
                ? children.length > 0
                  ? children.length + 1
                  : 2
                : 1;

              return (
                <React.Fragment key={fileKey}>
                  {/* File Section Top Summary Row */}
                  <Table.Tr
                    onClick={() => toggleFile(fileKey)}
                    style={{
                      cursor: "pointer",
                      fontWeight: 700,
                    }}
                  >
                    <Table.Td style={{ minWidth: 200, ...headerBgStyle }}>
                      <Group gap={4} wrap="nowrap" align="center">
                        <ActionIcon size="xs" variant="subtle" color="orange">
                          {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                        </ActionIcon>
                        <Text size="xs" fw={700} style={{ wordBreak: "break-word", whiteSpace: "normal" }}>
                          {fileName}
                        </Text>
                      </Group>
                    </Table.Td>

                    <Table.Td style={headerBgStyle}>
                      <Text size="xs" fw={600}>
                        {transactDate}
                      </Text>
                    </Table.Td>

                    {/* Description column in summary row displays ID Payer value */}
                    <Table.Td style={headerBgStyle}>
                      <Text size="xs" fw={600}>
                        {payerId}
                      </Text>
                    </Table.Td>

                    <Table.Td style={headerBgStyle}>{payRef}</Table.Td>
                    <Table.Td style={headerBgStyle}>-</Table.Td>

                    <Table.Td ta="right" style={headerBgStyle}>
                      {formatAmount(row.conf_payer_payable || fileRateCardTotal)}
                    </Table.Td>

                    <Table.Td ta="right" style={headerBgStyle}>
                      {formatAmount(row.auth_payer_payable || fileClaimedTotal)}
                    </Table.Td>

                    <Table.Td ta="right" style={headerBgStyle}>
                      <Text size="xs" fw={700} c={fileRaTotal !== null && fileRaTotal > 0 ? "green" : undefined}>
                        {fileRaTotal !== null ? formatAmount(fileRaTotal) : "-"}
                      </Text>
                    </Table.Td>

                    {/* RA Remarks column */}
                    <Table.Td
                      rowSpan={remarksRowSpan}
                      style={{ minWidth: 220, verticalAlign: "middle" }}
                    >
                      <Text size="xs" style={{ wordBreak: "break-word", whiteSpace: "normal" }}>
                        {fileComment}
                      </Text>
                    </Table.Td>
                  </Table.Tr>

                  {/* Child Activity Rows */}
                  {isExpanded &&
                    (children.length === 0 ? (
                      <Table.Tr>
                        <Table.Td colSpan={8}>
                          <Text size="xs" c="dimmed" fs="italic">
                            No activity line items in this file entry.
                          </Text>
                        </Table.Td>
                      </Table.Tr>
                    ) : (
                      children.map((child, cIdx) => {
                        const codeType = child.codeTypeName || "CPT";
                        const cptCode = child.code || "-";
                        const itemDesc = child.itemName || child.item_name || "-";
                        const denial = (child.denialCode || "").trim();
                        const denialDesc = child.claim_denial_desc || child.refusal_for_auth_reason || "";

                        const rateCard = child.conf_payer_payable;
                        const claimed = child.auth_payer_payable || child.conf_payer_payable;
                        const raCredit = child.ra_payer_credit;

                        return (
                          <Table.Tr key={`${fileKey}-child-${cIdx}`}>
                            {/* Render merged Indentation column (Col 1) for child activity rows */}
                            {cIdx === 0 && (
                              <Table.Td
                                rowSpan={children.length}
                                style={{ paddingLeft: 12, verticalAlign: "middle" }}
                              >
                                <Text size="xs" c="dimmed">
                                  ↳
                                </Text>
                              </Table.Td>
                            )}

                            <Table.Td>
                              <Tooltip label={codeType} position="top" withArrow openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                                <Text size="xs" fw={600} style={{ cursor: "default" }}>
                                  {cptCode}
                                </Text>
                              </Tooltip>
                            </Table.Td>

                            <Table.Td style={{ minWidth: 180 }}>
                              <Text size="xs" style={{ wordBreak: "break-word", whiteSpace: "normal" }}>
                                {itemDesc}
                              </Text>
                            </Table.Td>

                            <Table.Td>-</Table.Td>

                            {/* Denial Code column */}
                            <Table.Td>
                              {denial ? (
                                <Tooltip
                                  label={denialDesc ? `[${denial}] ${denialDesc}` : denial}
                                  position="top"
                                  withArrow
                                  openDelay={0}
                                  closeDelay={0}
                                  withinPortal
                                  zIndex={3000}
                                >
                                  <Text size="xs" style={{ cursor: "default" }}>
                                    {denial}
                                  </Text>
                                </Tooltip>
                              ) : (
                                <Text size="xs">-</Text>
                              )}
                            </Table.Td>

                            <Table.Td ta="right">{formatAmount(rateCard)}</Table.Td>
                            <Table.Td ta="right">{formatAmount(claimed)}</Table.Td>

                            <Table.Td ta="right">
                              <Text
                                size="xs"
                                fw={600}
                                c={raCredit !== null && raCredit !== undefined && parseFloat(String(raCredit)) > 0 ? "green" : undefined}
                              >
                                {formatAmount(raCredit)}
                              </Text>
                            </Table.Td>
                          </Table.Tr>
                        );
                      })
                    ))}
                </React.Fragment>
              );
            })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Card>
  );
}
