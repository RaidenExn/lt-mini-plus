import { useMemo, useEffect, useRef } from "react";
import { Table, Tooltip, Button, Text, Group, Loader } from "@mantine/core";
import { ExternalLink, Calendar } from "lucide-react";
import { DatePickerInput } from "@mantine/dates";
import { DataTableCard } from "./common/DataTableCard";
import { useThemeStore } from "../theme";
import { ehrService } from "../services/EhrService";
import { useDateFilteredData } from "../hooks/useDateFilteredData";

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

  const {
    displayData: displayAttachments,
    startDate,
    endDate,
    loading,
    handleStartDateChange,
    handleEndDateChange,
    setDisplayData,
  } = useDateFilteredData({
    fetchFn: (row, fromDate, toDate) =>
      ehrService.fetchAttachments(row, fromDate, toDate),
    selectedRow,
    initialData: attachments || [],
  });

  useEffect(() => {
    if (
      !deepEqual(prevAttachmentsRef.current, attachments) ||
      prevRowRef.current !== selectedRow
    ) {
      prevAttachmentsRef.current = attachments;
      prevRowRef.current = selectedRow;
      setDisplayData(attachments || []);
    }
  }, [attachments, selectedRow, setDisplayData]);

  const prevAttachmentsRef = useRef(attachments);
  const prevRowRef = useRef(selectedRow);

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
