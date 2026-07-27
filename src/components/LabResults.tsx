import { useState, useEffect, useRef, useMemo } from "react";
import { Table, Tooltip, Button, Text, Group, Loader } from "@mantine/core";
import { ExternalLink, Calendar } from "lucide-react";
import { DatePickerInput } from "@mantine/dates";
import { DataTableCard } from "./common/DataTableCard";
import { useThemeStore } from "../theme";
import { getDefaultDatePreset, formatApiDate } from "../utils/dateUtils";
import { ehrService } from "../services/EhrService";

function deepEqual(a: any, b: any): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

interface Attachment {
  reportedDate: string;
  name: string;
  category: string;
  downloadUrl?: string;
}

interface LabResultsProps {
  attachments: Attachment[];
  openPdfInNewTab: (url: string) => void;
  selectedRow?: any;
}

const LAB_COLUMNS = [
  { label: "Report Date", width: 130 },
  { label: "Name" },
  { label: "Action", width: 75, align: "right" as const },
];

export function LabResults({
  attachments,
  openPdfInNewTab,
  selectedRow,
}: LabResultsProps) {
  const primaryColor = useThemeStore((state) => state.primaryColor);

  const [displayAttachments, setDisplayAttachments] = useState<Attachment[]>(
    attachments || [],
  );
  const [startDate, setStartDate] = useState<Date | null>(
    () => getDefaultDatePreset(selectedRow)[0],
  );
  const [endDate, setEndDate] = useState<Date | null>(
    () => getDefaultDatePreset(selectedRow)[1],
  );
  const [loading, setLoading] = useState(false);

  const prevAttachmentsRef = useRef(attachments);
  const prevRowRef = useRef(selectedRow);
  const attachmentsKey = useMemo(
    () => JSON.stringify(attachments),
    [attachments],
  );

  useEffect(() => {
    if (
      !deepEqual(prevAttachmentsRef.current, attachments) ||
      !deepEqual(prevRowRef.current, selectedRow)
    ) {
      prevAttachmentsRef.current = attachments;
      prevRowRef.current = selectedRow;
      setDisplayAttachments(attachments || []);
      const [defaultStart, defaultEnd] = getDefaultDatePreset(selectedRow);
      setStartDate(defaultStart);
      setEndDate(defaultEnd);
    }
  }, [attachmentsKey, selectedRow]);

  const handleStartDateChange = async (val: any) => {
    const newStart = val ? (val instanceof Date ? val : new Date(val)) : null;
    setStartDate(newStart);
    if (!selectedRow) return;

    const effectiveStart = newStart || getDefaultDatePreset(selectedRow)[0];
    const effectiveEnd = endDate || getDefaultDatePreset(selectedRow)[1];

    setLoading(true);
    try {
      const fromDate = formatApiDate(effectiveStart);
      const toDate = formatApiDate(effectiveEnd);
      const newAttachments = await ehrService.fetchAttachments(
        selectedRow,
        fromDate,
        toDate,
      );
      setDisplayAttachments(newAttachments);
    } catch (err) {
      console.error(
        "[LabResults] Failed to reload attachments for updated start date:",
        err,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleEndDateChange = async (val: any) => {
    const newEnd = val ? (val instanceof Date ? val : new Date(val)) : null;
    setEndDate(newEnd);
    if (!selectedRow) return;

    const effectiveStart = startDate || getDefaultDatePreset(selectedRow)[0];
    const effectiveEnd = newEnd || getDefaultDatePreset(selectedRow)[1];

    setLoading(true);
    try {
      const fromDate = formatApiDate(effectiveStart);
      const toDate = formatApiDate(effectiveEnd);
      const newAttachments = await ehrService.fetchAttachments(
        selectedRow,
        fromDate,
        toDate,
      );
      setDisplayAttachments(newAttachments);
    } catch (err) {
      console.error(
        "[LabResults] Failed to reload attachments for updated end date:",
        err,
      );
    } finally {
      setLoading(false);
    }
  };

  const isEmpty = !displayAttachments || displayAttachments.length === 0;

  const headerAction = (
    <Group gap={4} align="center" wrap="nowrap">
      {loading && <Loader size={12} color={primaryColor} />}
      <DatePickerInput
        placeholder="From Date"
        leftSection={<Calendar size={11} />}
        value={startDate}
        onChange={handleStartDateChange}
        valueFormat="DD/MM/YYYY"
        size="xs"
        clearable
        h={24}
        w={110}
        styles={{
          input: {
            height: "24px",
            minHeight: "24px",
            fontSize: "10px",
            fontWeight: 600,
            paddingLeft: "22px",
            paddingRight: "6px",
          },
        }}
      />
      <Text size="xs" c="dimmed" fz={10} fw={700}>
        -
      </Text>
      <DatePickerInput
        placeholder="To Date"
        leftSection={<Calendar size={11} />}
        value={endDate}
        onChange={handleEndDateChange}
        valueFormat="DD/MM/YYYY"
        size="xs"
        clearable
        h={24}
        w={110}
        styles={{
          input: {
            height: "24px",
            minHeight: "24px",
            fontSize: "10px",
            fontWeight: 600,
            paddingLeft: "22px",
            paddingRight: "6px",
          },
        }}
      />
    </Group>
  );

  return (
    <DataTableCard
      title="LAB & RADIOLOGY RESULTS"
      count={displayAttachments?.length || 0}
      action={headerAction}
      columns={LAB_COLUMNS}
      isEmpty={isEmpty}
      emptyText={
        loading ? "Reloading lab results..." : "No result documents recorded."
      }
      verticalSpacing="2px"
      horizontalSpacing="xs"
    >
      {displayAttachments?.map((item, i) => (
        <Table.Tr key={i}>
          <Table.Td style={{ whiteSpace: "nowrap", padding: "3px 8px" }}>
            <Text size="xs" fw={400} fz={11}>
              {item.reportedDate}
            </Text>
          </Table.Td>
          <Table.Td style={{ padding: "3px 8px" }}>
            <Tooltip
              label={item.name}
              openDelay={0}
              closeDelay={0}
              withinPortal
              zIndex={3000}
            >
              <Text size="xs" fz={11} truncate>
                {item.name}
              </Text>
            </Tooltip>
          </Table.Td>
          <Table.Td ta="right" style={{ padding: "2px 8px" }}>
            {item.downloadUrl ? (
              <Tooltip
                label="Open report document"
                openDelay={0}
                closeDelay={0}
                withinPortal
                zIndex={3000}
              >
                <Button
                  size="xxs"
                  variant="outline"
                  color="orange"
                  leftSection={<ExternalLink size={10} />}
                  onClick={() => openPdfInNewTab(item.downloadUrl!)}
                  h={20}
                  fz={10}
                  px={6}
                >
                  Open
                </Button>
              </Tooltip>
            ) : (
              <Text size="xs" c="dimmed">
                -
              </Text>
            )}
          </Table.Td>
        </Table.Tr>
      ))}
    </DataTableCard>
  );
}
