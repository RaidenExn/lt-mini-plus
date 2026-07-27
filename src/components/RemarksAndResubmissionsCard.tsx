import React from "react";
import { Table, Text, Group, Badge, Stack } from "@mantine/core";
import { AppCard } from "./common/AppCard";
import { MessageSquare, FileText } from "lucide-react";

interface RemarksAndResubmissionsCardProps {
  remarks?: any[];
  resubmissions?: any[];
  resubmissionReasons?: any[];
  claimHistory?: any[];
}

function isResubmissionFile(fileName: string): boolean {
  return /resub|resubmit|correction|complaint/i.test(String(fileName || ""));
}

function correctionType(value: any): string {
  const id = Number(value);
  if (id === 1) return "Correction";
  if (id === 2) return "Internal Complaints";
  if (id === 3) return "Reconciliation";
  const raw = String(value ?? "");
  return raw || "";
}

function getRemarkDate(item: any): string {
  return (
    item.remarks_date ??
    item.transact_date ??
    item.captured_on ??
    item.created_on ??
    "-"
  );
}

function getRemarkUser(item: any): string {
  return item.user_name ?? item.created_by ?? "-";
}

function getRemarkText(item: any): string {
  const statusId = Number(item.status_id || 0);
  if (statusId === 1) return item.remarks_ra ?? item.remarks ?? "-";
  if (statusId === 2) return item.remarks_write_off ?? item.remarks ?? "-";
  if (statusId === 3) return item.remarks_resub ?? item.remarks ?? "-";
  if (statusId === 4) return item.remarks_pat_pay_ar ?? item.remarks ?? "-";
  return item.remarks ?? item.ra_claim_comment ?? item.comments ?? "-";
}

function getRemarkSource(item: any): string {
  const statusId = Number(item.status_id || 0);
  if (statusId === 1) return "RA Remarks";
  if (statusId === 2) return "Write Off Remarks";
  if (statusId === 3) return "Resubmission Remarks";
  return item.remarks_from ?? "Other";
}

function RemarksCard({ items }: { items: any[] }) {
  return (
    <AppCard p="sm">
      <Group
        gap="xs"
        mb="xs"
        pb="xs"
        style={{ borderBottom: "1px solid var(--mantine-color-border)" }}
      >
        <MessageSquare size={14} color="var(--mantine-color-dimmed)" />
        <Text size="xs" fw={800}>
          REMARKS
        </Text>
        <Badge size="xs" variant="light" color="gray">
          {items.length}
        </Badge>
      </Group>
      {items.length === 0 ? (
        <Text size="xs" c="dimmed">
          No remarks recorded.
        </Text>
      ) : (
        <Table
          verticalSpacing="xs"
          horizontalSpacing="xs"
          withColumnBorders
          highlightOnHover
          fz="xs"
        >
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={80}>Date</Table.Th>
              <Table.Th w={80}>Source</Table.Th>
              <Table.Th w={80}>User</Table.Th>
              <Table.Th>Remarks</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.map((item, i) => (
              <Table.Tr key={i}>
                <Table.Td>{getRemarkDate(item)}</Table.Td>
                <Table.Td>{getRemarkSource(item)}</Table.Td>
                <Table.Td>{getRemarkUser(item)}</Table.Td>
                <Table.Td
                  style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
                >
                  {getRemarkText(item)}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </AppCard>
  );
}

function buildResubmissionRows(
  reasons: any[],
  files: any[],
  claimHistory: any[],
): any[] {
  const seen = new Set<string>();
  const rows: any[] = [];

  const push = (
    date: string,
    comment: string,
    source: string,
    type: string,
    user: string,
  ) => {
    const trimmed = comment.trim();
    if (!trimmed) return;
    const key = `${date}|${trimmed}`;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push({ date, comment: trimmed, source, type, user });
  };

  for (const item of reasons ?? []) {
    push(
      item.resubmit_reason_createdon ?? "-",
      item.resubmit_reason_desc ?? item.resubmit_reason_captured ?? "",
      item.source ?? "Saved Comment",
      correctionType(
        item.resubmit_reason_type ??
          item.correction_id ??
          item.resub_reason_type ??
          item.type,
      ),
      String(item.resubmit_reason_createdby ?? "").trim() || "-",
    );
  }

  for (const item of files ?? []) {
    push(
      item.transact_date ?? "-",
      item.ra_claim_comment ?? item.remarks ?? item.comments ?? "",
      item.source ?? "RA File",
      item.type ?? "",
      item.user_name ?? "-",
    );
  }

  for (const item of claimHistory ?? []) {
    if (!isResubmissionFile(item.file_name)) continue;
    push(
      item.transact_date ?? "-",
      item.ra_claim_comment ?? "",
      item.source ?? "Claim History",
      "",
      "-",
    );
  }

  return rows;
}

function ResubmissionsCard({ items }: { items: any[] }) {
  return (
    <AppCard p="sm">
      <Group
        gap="xs"
        mb="xs"
        pb="xs"
        style={{ borderBottom: "1px solid var(--mantine-color-border)" }}
      >
        <FileText size={14} color="var(--mantine-color-dimmed)" />
        <Text size="xs" fw={800}>
          RESUBMISSIONS
        </Text>
        <Badge size="xs" variant="light" color="gray">
          {items.length}
        </Badge>
      </Group>
      {items.length === 0 ? (
        <Text size="xs" c="dimmed">
          No resubmissions recorded.
        </Text>
      ) : (
        <Table
          verticalSpacing="xs"
          horizontalSpacing="xs"
          withColumnBorders
          highlightOnHover
          fz="xs"
        >
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={80}>Date</Table.Th>
              <Table.Th w={90}>Type</Table.Th>
              <Table.Th w={80}>Source</Table.Th>
              <Table.Th w={80}>User</Table.Th>
              <Table.Th>Comments</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.map((item, i) => (
              <Table.Tr key={i}>
                <Table.Td>{item.date}</Table.Td>
                <Table.Td>{item.type}</Table.Td>
                <Table.Td>{item.source}</Table.Td>
                <Table.Td>{item.user}</Table.Td>
                <Table.Td
                  style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
                >
                  {item.comment}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </AppCard>
  );
}

export function RemarksAndResubmissionsCard({
  remarks,
  resubmissions,
  resubmissionReasons,
  claimHistory,
}: RemarksAndResubmissionsCardProps) {
  const filteredRemarks = (remarks ?? []).filter(
    (item) => getRemarkText(item) !== "-",
  );
  const resubmissionRows = buildResubmissionRows(
    resubmissionReasons ?? [],
    resubmissions ?? [],
    claimHistory ?? [],
  );

  return (
    <Stack gap="md">
      <RemarksCard items={filteredRemarks} />
      <ResubmissionsCard items={resubmissionRows} />
    </Stack>
  );
}
