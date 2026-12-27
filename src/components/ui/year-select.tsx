"use client";

import { useState } from "react";
import { THIS_YEAR } from "../../lib/dates";
import { Input } from "./input";
import { Select, SelectItem } from "./select";

const YEARS = Array.from({ length: 40 }, (_, i) => String(THIS_YEAR - i));
const EARLIEST_PRESET = THIS_YEAR - 39;

// Dark-themed year dropdown with 40 recent years + "Earlier / custom" for older ones.
export function YearSelect({
  value,
  onChange,
  placeholder = "Year (optional)",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const [custom, setCustom] = useState(value !== "" && !YEARS.includes(value));

  return (
    <div className="space-y-1.5">
      <Select
        value={YEARS.includes(value) ? value : (value || custom) ? "earlier" : ""}
        placeholder={placeholder}
        onValueChange={(next) => {
          if (next === "earlier") {
            setCustom(true);
            onChange("");
          } else {
            setCustom(false);
            onChange(next);
          }
        }}
      >
        {YEARS.map((year) => (
          <SelectItem key={year} value={year}>{year}</SelectItem>
        ))}
        <SelectItem value="earlier">Earlier / custom year</SelectItem>
      </Select>
      {custom && (
        <Input
          type="number"
          min={1900}
          max={EARLIEST_PRESET}
          placeholder={`Year before ${EARLIEST_PRESET}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
