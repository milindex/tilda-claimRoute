'use client';

import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { NOTE_MIN_LENGTH, QUEUE_LABELS } from '@/domain/constants';
import { QUEUES, type Queue } from '@/domain/types';

export type BulkActionKind = 'reroute' | 'note';

const NOTE_MAX_LENGTH = 1000;

const DIALOG_CONTENT_CLASSES =
  'max-sm:inset-0 max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:flex max-sm:flex-col max-sm:overflow-y-auto max-sm:rounded-none max-sm:content-start sm:max-w-md';

function isQueue(value: string): value is Queue {
  return (QUEUES as readonly string[]).includes(value);
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

interface DialogFooterButtonsProps {
  pending: boolean;
  submitLabel: string;
  onCancel: () => void;
}

function DialogFooterButtons({ pending, submitLabel, onCancel }: DialogFooterButtonsProps) {
  return (
    <div className="mt-auto flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
      <Button
        type="button"
        variant="outline"
        onClick={onCancel}
        disabled={pending}
        className="min-h-11 md:min-h-8"
      >
        Cancel
      </Button>
      <Button type="submit" disabled={pending} className="min-h-11 md:min-h-8">
        {pending ? (
          <>
            <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
            Applying...
          </>
        ) : (
          submitLabel
        )}
      </Button>
    </div>
  );
}

export interface BulkActionDialogsProps {
  action: BulkActionKind | null;
  pending: boolean;
  onCancel: () => void;
  onRerouteSubmit: (newQueue: Queue, note: string) => Promise<void> | void;
  onNoteSubmit: (note: string) => Promise<void> | void;
}

/** Modal forms for bulk reroute and bulk add note (AGENT.md Section 21.16). */
export function BulkActionDialogs({
  action,
  pending,
  onCancel,
  onRerouteSubmit,
  onNoteSubmit,
}: BulkActionDialogsProps) {
  if (action === 'reroute') {
    return <BulkRerouteDialog pending={pending} onCancel={onCancel} onSubmit={onRerouteSubmit} />;
  }
  if (action === 'note') {
    return <BulkNoteDialog pending={pending} onCancel={onCancel} onSubmit={onNoteSubmit} />;
  }
  return null;
}

interface RerouteDialogProps {
  pending: boolean;
  onCancel: () => void;
  onSubmit: (newQueue: Queue, note: string) => Promise<void> | void;
}

function BulkRerouteDialog({ pending, onCancel, onSubmit }: RerouteDialogProps) {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ queue?: string; note?: string }>({});

  const queueId = 'bulk-reroute-queue';
  const queueErrorId = `${queueId}-error`;
  const noteId = 'bulk-reroute-note';
  const noteErrorId = `${noteId}-error`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const trimmedNote = note.trim();
    const nextErrors: { queue?: string; note?: string } = {};
    if (queue === null) {
      nextErrors.queue = 'Choose a queue.';
    }
    if (trimmedNote.length < NOTE_MIN_LENGTH) {
      nextErrors.note = `Enter a note of at least ${NOTE_MIN_LENGTH} characters.`;
    }
    setErrors(nextErrors);
    if (nextErrors.queue !== undefined || nextErrors.note !== undefined || queue === null) {
      return;
    }

    await onSubmit(queue, trimmedNote);
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) {
          onCancel();
        }
      }}
    >
      <DialogContent className={DIALOG_CONTENT_CLASSES} aria-busy={pending || undefined}>
        <DialogHeader>
          <DialogTitle>Bulk reroute claims</DialogTitle>
          <DialogDescription>
            Move selected claims that are in review to another queue and return them to Open.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-1 flex-col gap-4"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className="space-y-2">
            <Label htmlFor={queueId}>New queue</Label>
            <Select
              value={queue}
              onValueChange={(value) => {
                if (typeof value === 'string' && isQueue(value)) {
                  setQueue(value);
                  setErrors((prev) => ({ ...prev, queue: undefined }));
                }
              }}
            >
              <SelectTrigger
                id={queueId}
                disabled={pending}
                aria-invalid={errors.queue ? true : undefined}
                aria-describedby={errors.queue ? queueErrorId : undefined}
                className="min-h-11 w-full md:min-h-8"
              >
                <SelectValue placeholder="Select a queue">
                  {(value: unknown) =>
                    typeof value === 'string' && value in QUEUE_LABELS
                      ? QUEUE_LABELS[value as Queue]
                      : 'Select a queue'
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {QUEUES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {QUEUE_LABELS[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError id={queueErrorId} message={errors.queue} />
          </div>

          <div className="space-y-2">
            <Label htmlFor={noteId}>Note</Label>
            <Textarea
              id={noteId}
              rows={3}
              maxLength={NOTE_MAX_LENGTH}
              value={note}
              disabled={pending}
              placeholder="Explain why these claims are moving to another queue."
              aria-invalid={errors.note ? true : undefined}
              aria-describedby={errors.note ? noteErrorId : undefined}
              onChange={(event) => {
                setNote(event.target.value);
                setErrors((prev) => ({ ...prev, note: undefined }));
              }}
              className="min-h-24"
            />
            <FieldError id={noteErrorId} message={errors.note} />
          </div>

          <DialogFooterButtons pending={pending} submitLabel="Reroute claims" onCancel={onCancel} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface NoteDialogProps {
  pending: boolean;
  onCancel: () => void;
  onSubmit: (note: string) => Promise<void> | void;
}

function BulkNoteDialog({ pending, onCancel, onSubmit }: NoteDialogProps) {
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ note?: string }>({});

  const noteId = 'bulk-note-note';
  const noteErrorId = `${noteId}-error`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const trimmedNote = note.trim();
    if (trimmedNote.length < NOTE_MIN_LENGTH) {
      setErrors({ note: `Enter a note of at least ${NOTE_MIN_LENGTH} characters.` });
      return;
    }
    setErrors({});
    await onSubmit(trimmedNote);
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) {
          onCancel();
        }
      }}
    >
      <DialogContent className={DIALOG_CONTENT_CLASSES} aria-busy={pending || undefined}>
        <DialogHeader>
          <DialogTitle>Bulk add note</DialogTitle>
          <DialogDescription>
            Add the same note to the audit trail of each selected claim without changing its status.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-1 flex-col gap-4"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className="space-y-2">
            <Label htmlFor={noteId}>Note</Label>
            <Textarea
              id={noteId}
              rows={3}
              maxLength={NOTE_MAX_LENGTH}
              value={note}
              disabled={pending}
              placeholder="Enter a note for the audit trail."
              aria-invalid={errors.note ? true : undefined}
              aria-describedby={errors.note ? noteErrorId : undefined}
              onChange={(event) => {
                setNote(event.target.value);
                setErrors((prev) => ({ ...prev, note: undefined }));
              }}
              className="min-h-24"
            />
            <FieldError id={noteErrorId} message={errors.note} />
          </div>

          <DialogFooterButtons
            pending={pending}
            submitLabel="Add note to claims"
            onCancel={onCancel}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
