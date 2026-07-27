import { useState, useEffect, useRef } from "react";
import { getDefaultDatePreset, formatApiDate } from "../utils/dateUtils";
import { ehrService } from "../services/EhrService";

interface UseDateFilteredDataOptions<T, R> {
  fetchFn: (selectedRow: T, fromDate: string, toDate: string) => Promise<R[]>;
  selectedRow: T | undefined;
  initialData: R[];
}

export function useDateFilteredData<T, R>({
  fetchFn,
  selectedRow,
  initialData,
}: UseDateFilteredDataOptions<T, R>) {
  const [displayData, setDisplayData] = useState<R[]>(initialData || []);
  const [startDate, setStartDate] = useState<Date | null>(
    () => getDefaultDatePreset(selectedRow)[0],
  );
  const [endDate, setEndDate] = useState<Date | null>(
    () => getDefaultDatePreset(selectedRow)[1],
  );
  const [loading, setLoading] = useState(false);

  const prevDataRef = useRef(initialData);
  const prevRowRef = useRef(selectedRow);

  useEffect(() => {
    if (
      prevDataRef.current !== initialData ||
      prevRowRef.current !== selectedRow
    ) {
      prevDataRef.current = initialData;
      prevRowRef.current = selectedRow;
      setDisplayData(initialData || []);
      const [defaultStart, defaultEnd] = getDefaultDatePreset(selectedRow);
      setStartDate(defaultStart);
      setEndDate(defaultEnd);
    }
  }, [initialData, selectedRow]);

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
      const newData = await fetchFn(selectedRow, fromDate, toDate);
      setDisplayData(newData);
    } catch (err) {
      console.error(
        "[useDateFilteredData] Failed to reload for updated start date:",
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
      const newData = await fetchFn(selectedRow, fromDate, toDate);
      setDisplayData(newData);
    } catch (err) {
      console.error(
        "[useDateFilteredData] Failed to reload for updated end date:",
        err,
      );
    } finally {
      setLoading(false);
    }
  };

  return {
    displayData,
    startDate,
    endDate,
    loading,
    handleStartDateChange,
    handleEndDateChange,
    setDisplayData,
  };
}
