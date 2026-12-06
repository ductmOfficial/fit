import { BackupError, exportBackup, parseBackup, restoreBackup, type Backup } from "@fit/db";
import { Button } from "@ductmofficial/sen-ui";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { DatabaseBackupIcon } from "lucide-react";

import { IconTile } from "./fitness";
import { CARD } from "./metrics";
import { getDb } from "../db/client";
import { invalidateData } from "../db/queries";
import type { MessageKey } from "../i18n/messages";
import { useT } from "../i18n/translate";
import { toLocalDay } from "../lib/day";
import { downloadJson } from "../lib/download";
import { formatDate } from "../lib/format";
import { usePreferences } from "../lib/preferences";

const ERRORS: Record<BackupError["reason"], MessageKey> = {
  "not-a-backup": "backup.notABackup",
  "unknown-version": "backup.unknownVersion",
  "invalid-data": "backup.invalid",
};

/** Downloads a backup of the data on this device. */
export async function saveCurrentData(): Promise<void> {
  const backup = await exportBackup(await getDb());
  downloadJson(`fit-backup-${toLocalDay(new Date())}.json`, backup);
}

/** Download every row as JSON, or replace all data with a backup file after confirming. */
export function BackupSection() {
  const t = useT();
  const { locale } = usePreferences();
  const client = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (file: File) => {
    setMessage(null);
    try {
      setPending(parseBackup(JSON.parse(await file.text()) as unknown));
    } catch (error) {
      const key = error instanceof BackupError ? ERRORS[error.reason] : "backup.notABackup";
      setMessage({ text: t(key), error: true });
    }
  };

  const restore = async (backup: Backup) => {
    setBusy(true);
    try {
      // Keep a copy of what is about to be replaced.
      await saveCurrentData();
      await restoreBackup(await getDb(), backup);
      await invalidateData(client);
      setMessage({ text: t("backup.restored"), error: false });
    } catch (error) {
      const key = error instanceof BackupError ? ERRORS[error.reason] : "backup.invalid";
      setMessage({ text: t(key), error: true });
    } finally {
      setPending(null);
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="backup-title" className={`flex flex-col gap-3 p-4 md:p-5 ${CARD}`}>
      <div className="flex min-h-11 items-center gap-2.5">
        <IconTile icon={DatabaseBackupIcon} />
        <h2 id="backup-title" className="text-base font-semibold">
          {t("backup.title")}
        </h2>
      </div>
      <p className="text-sen-sm text-sen-fg-muted">{t("backup.note")}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => {
            void saveCurrentData().then(
              () => {
                setMessage({ text: t("backup.downloaded"), error: false });
              },
              () => {
                setMessage({ text: t("common.saveFailed"), error: true });
              },
            );
          }}
        >
          {t("backup.download")}
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => {
            fileInputRef.current?.click();
          }}
        >
          {t("backup.restore")}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          aria-label={t("backup.file")}
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void onFile(file);
          }}
        />
      </div>
      {pending && (
        <div className="flex flex-col gap-3 rounded-sen-md border border-sen-border-subtle p-3">
          <p>{t("backup.confirm", { date: formatDate(new Date(pending.exportedAt), locale) })}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy}
              onClick={() => {
                void restore(pending);
              }}
            >
              {t("backup.replace")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setPending(null);
              }}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      )}
      {message && (
        <p
          role={message.error ? "alert" : "status"}
          className={message.error ? "text-sen-danger" : ""}
        >
          {message.text}
        </p>
      )}
    </section>
  );
}
