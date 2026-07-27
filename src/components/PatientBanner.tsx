import React from "react";
import { Group, Text, Tooltip, Box } from "@mantine/core";
import { AppCard } from "./common/AppCard";
import { resolveRealEncounterStartTime } from "../utils/formatters";

interface PatientBannerProps {
  encounterData: any;
}

function formatTrimmedAge(selected: any): string {
  if (!selected) return "-";

  const rawYrs = Number(selected.age_years ?? selected.years ?? 0);
  if (!isNaN(rawYrs) && rawYrs >= 1) return `${Math.floor(rawYrs)} yr`;

  const rawMths = Number(selected.age_months ?? selected.months ?? 0);
  if (!isNaN(rawMths) && rawMths >= 1) return `${Math.floor(rawMths)} m`;

  const rawDays = Number(selected.age_days ?? selected.days ?? 0);
  if (!isNaN(rawDays) && rawDays >= 1) return `${Math.floor(rawDays)} days`;

  const raw = String(selected.age || "").trim();
  if (raw) {
    const yMatch = raw.match(/(\d+(?:\.\d+)?)\s*(years?|yrs?|y)/i);
    if (yMatch && Number(yMatch[1]) >= 1)
      return `${Math.floor(Number(yMatch[1]))} yr`;

    const mMatch = raw.match(/(\d+(?:\.\d+)?)\s*(months?|mths?|m)/i);
    if (mMatch && Number(mMatch[1]) >= 1)
      return `${Math.floor(Number(mMatch[1]))} m`;

    const dMatch = raw.match(/(\d+(?:\.\d+)?)\s*(days?|d)/i);
    if (dMatch && Number(dMatch[1]) >= 1)
      return `${Math.floor(Number(dMatch[1]))} days`;

    if (/^\d+(?:\.\d+)?$/.test(raw)) return `${Math.floor(Number(raw))} yr`;
    return raw;
  }

  return "-";
}

export const PatientBanner: React.FC<PatientBannerProps> = ({
  encounterData,
}) => {
  if (!encounterData) {
    return <Box style={{ flex: 1 }} />;
  }

  const selected = encounterData?.selected;

  const firstNonEmpty = (list: any[]) => {
    for (const item of list) {
      if (
        item !== null &&
        item !== undefined &&
        String(item).trim() !== "" &&
        String(item).trim() !== "-"
      ) {
        return String(item).trim();
      }
    }
    return "-";
  };

  const patientName = selected?.patient_name || "-";
  const gender = selected?.description || selected?.gender || "-";
  const trimmedAge = formatTrimmedAge(selected);
  const doctor = selected?.phy_name || selected?.physician_name || "-";

  const cardNo = firstNonEmpty([
    selected?.card_no,
    selected?.insurance_policy_id,
    selected?.cardNo,
    selected?.tpa_policy_id,
    selected?.payer_code,
    selected?.submitted_member_id,
    selected?.insurance_card_no,
    selected?.cardno,
    selected?.member_id,
    encounterData?.activities?.[0]?.card_no,
    encounterData?.activities?.[0]?.insurance_policy_id,
    encounterData?.activities?.[0]?.tpa_policy_id,
    encounterData?.activities?.[0]?.patient_insurance_tpa_policy_id,
    encounterData?.visits?.[0]?.card_no,
    encounterData?.visits?.[0]?.insurance_policy_id,
    encounterData?.remittanceHistory?.[0]?.card_no,
  ]);

  const receiver = firstNonEmpty([
    selected?.receiver_name,
    selected?.receiverName,
    selected?.tpa_company_name,
    selected?.tpa_name,
    selected?.receiver,
    encounterData?.activities?.[0]?.receiver_name,
    encounterData?.activities?.[0]?.tpa_company_name,
    encounterData?.visits?.[0]?.receiver_name,
  ]);

  const payer = firstNonEmpty([
    selected?.payer_name,
    selected?.payerName,
    selected?.insurance_company_name,
    selected?.insurance_name,
    selected?.payer,
    selected?.payer_type,
    encounterData?.activities?.[0]?.payer_name,
    encounterData?.activities?.[0]?.insurance_company_name,
    encounterData?.visits?.[0]?.payer_name,
    encounterData?.visits?.[0]?.payer_type,
  ]);

  const network = firstNonEmpty([
    selected?.network_name,
    selected?.networkName,
    selected?.ins_plan,
    selected?.ins_plan_code,
    selected?.rate_card_name,
    selected?.network,
    selected?.plan_network_name,
    selected?.policy_name,
    selected?.network_type,
    encounterData?.activities?.[0]?.network_name,
    encounterData?.activities?.[0]?.ins_plan,
    encounterData?.activities?.[0]?.rate_card_name,
    encounterData?.activities?.[0]?.network,
    encounterData?.visits?.[0]?.network_name,
    encounterData?.visits?.[0]?.network,
  ]);

  const realEncounterStartTime = resolveRealEncounterStartTime(selected);

  return (
    <AppCard
      px="xs"
      py={2}
      style={{
        flex: 1,
        minWidth: 0,
        height: 30,
        display: "flex",
        justifyContent: "center",
      }}
    >
      <Group
        gap={6}
        align="center"
        wrap="nowrap"
        justify="space-between"
        style={{ width: "100%", overflow: "hidden" }}
      >
        <Tooltip
          label={`Patient: ${patientName}`}
          openDelay={0}
          closeDelay={0}
          withinPortal
          zIndex={3000}
        >
          <Text
            size="xs"
            fw={500}
            style={{ whiteSpace: "nowrap", flexShrink: 0 }}
          >
            {patientName}
          </Text>
        </Tooltip>

        <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>
          |
        </Text>

        <Text
          size="xs"
          fw={400}
          c="orange"
          style={{ whiteSpace: "nowrap", flexShrink: 0 }}
        >
          {gender}
        </Text>

        <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>
          |
        </Text>

        <Text
          size="xs"
          fw={400}
          style={{ whiteSpace: "nowrap", flexShrink: 0 }}
        >
          {trimmedAge}
        </Text>

        <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>
          |
        </Text>

        <Tooltip
          label={`Doctor: ${doctor}`}
          openDelay={0}
          closeDelay={0}
          withinPortal
          zIndex={3000}
        >
          <Text
            size="xs"
            fw={400}
            style={{
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              flexShrink: 1,
              minWidth: 0,
            }}
          >
            {doctor}
          </Text>
        </Tooltip>

        <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>
          |
        </Text>

        <Tooltip
          label={`Card Number: ${cardNo}`}
          openDelay={0}
          closeDelay={0}
          withinPortal
          zIndex={3000}
        >
          <Text
            size="xs"
            fw={500}
            style={{ whiteSpace: "nowrap", flexShrink: 0 }}
          >
            {cardNo}
          </Text>
        </Tooltip>

        <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>
          |
        </Text>

        <Tooltip
          label={`Receiver: ${receiver}`}
          openDelay={0}
          closeDelay={0}
          withinPortal
          zIndex={3000}
        >
          <Text
            size="xs"
            fw={400}
            style={{
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              flexShrink: 1,
              minWidth: 0,
            }}
          >
            {receiver}
          </Text>
        </Tooltip>

        <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>
          |
        </Text>

        <Tooltip
          label={`Payer: ${payer}`}
          openDelay={0}
          closeDelay={0}
          withinPortal
          zIndex={3000}
        >
          <Text
            size="xs"
            fw={400}
            style={{
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              flexShrink: 1,
              minWidth: 0,
            }}
          >
            {payer}
          </Text>
        </Tooltip>

        <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>
          |
        </Text>

        <Tooltip
          label={`Network: ${network}`}
          openDelay={0}
          closeDelay={0}
          withinPortal
          zIndex={3000}
        >
          <Text
            size="xs"
            fw={400}
            style={{
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              flexShrink: 1,
              minWidth: 0,
            }}
          >
            {network}
          </Text>
        </Tooltip>

        <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>
          |
        </Text>

        <Text
          size="xs"
          fw={700}
          style={{ whiteSpace: "nowrap", flexShrink: 0 }}
        >
          {realEncounterStartTime}
        </Text>
      </Group>
    </AppCard>
  );
};
