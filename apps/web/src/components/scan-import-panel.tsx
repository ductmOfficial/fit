import type { MassUnit } from "@fit/core";
import { Button } from "@ductmofficial/sen-ui";
import { ClipboardPasteIcon, CopyIcon } from "lucide-react";
import { useId, useState } from "react";

import { useT } from "../i18n/translate";
import { usePreferences } from "../lib/preferences";
import {
  parseScanImport,
  templateText,
  type ImportResult,
  type ScanImport,
} from "../lib/scan-import";
import { Card } from "./fitness";

const FIELD =
  "w-full rounded-sen-md border border-sen-border bg-[var(--fit-card)] px-3 py-2 font-mono text-sen-sm text-sen-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sen-focus-ring";

/**
 * Copies a JSON template for an AI assistant to fill in from a station's report, and reads the
 * filled template back into the report form. Nothing is saved here.
 */
export function ScanImportPanel({
  unit,
  onImport,
}: {
  readonly unit: MassUnit;
  readonly onImport: (data: ScanImport) => void;
}) {
  const t = useT();
  const { locale } = usePreferences();
  const id = useId();
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const [pasted, setPasted] = useState("");
  const [outcome, setOutcome] = useState<ImportResult | null>(null);

  const copyTemplate = () => {
    navigator.clipboard.writeText(templateText(locale)).then(
      () => {
        setCopy("copied");
      },
      () => {
        setCopy("failed");
      },
    );
  };

  const fill = () => {
    const result = parseScanImport(pasted, unit);
    setOutcome(result);
    if (result.ok) onImport(result.data);
  };

  return (
    <Card id={`${id}-title`} icon={ClipboardPasteIcon} tone="lime" title={t("scanImport.title")}>
      <p className="text-sen-sm text-sen-fg-muted">{t("scanImport.intro")}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={copyTemplate}>
          <CopyIcon aria-hidden="true" className="size-4" />
          {t("scanImport.copy")}
        </Button>
        <p role="status" className="text-sen-sm text-sen-fg-muted">
          {copy === "copied" && t("scanImport.copied")}
        </p>
      </div>
      {copy === "failed" && (
        <div className="flex flex-col gap-1.5">
          <p role="alert" className="text-sen-sm">
            {t("scanImport.copyFailed")}
          </p>
          <label htmlFor={`${id}-template`} className="text-sen-sm font-medium">
            {t("scanImport.template")}
          </label>
          <textarea
            id={`${id}-template`}
            readOnly
            rows={6}
            value={templateText(locale)}
            className={FIELD}
          />
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-paste`} className="text-sen-sm font-medium">
          {t("scanImport.paste")}
        </label>
        <textarea
          id={`${id}-paste`}
          rows={5}
          spellCheck={false}
          value={pasted}
          onChange={(event) => {
            setPasted(event.target.value);
          }}
          className={FIELD}
        />
      </div>
      <Button
        variant="secondary"
        className="self-start"
        disabled={pasted.trim() === ""}
        onClick={fill}
      >
        {t("scanImport.fill")}
      </Button>
      <div role="status" className="text-sen-sm">
        {outcome?.ok === true && (
          <>
            <p className="font-medium">{t("scanImport.filled", { count: outcome.data.filled })}</p>
            {outcome.data.skipped.length > 0 && (
              <>
                <p className="mt-1 text-sen-fg-muted">{t("scanImport.skipped")}</p>
                <ul className="list-disc pl-5 text-sen-fg-muted">
                  {outcome.data.skipped.map((s) => (
                    <li key={s.path}>
                      <code>{s.path}</code>: {t(`scanImport.reason.${s.reason}`)}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
        {outcome?.ok === false && (
          <p className="text-sen-danger">{t(`scanImport.error.${outcome.error}`)}</p>
        )}
      </div>
    </Card>
  );
}
