import { useState } from 'react';
import type { ReactNode } from 'react';
import { Popover } from '@heroui/react';
import { GridList, GridListItem } from 'react-aria-components';
import { Check } from 'lucide-react';
import { Button } from './Button';

export interface ChatHistoryItem {
  id: string;
  title: string;
  /** Shown at the end of the row, e.g. the date of the last message. */
  meta: string;
}

export interface ChatHistoryProps {
  /** Icon of the toggle button. */
  trigger: ReactNode;
  /** The toggle's name and the list's name, e.g. "History". */
  label: string;
  items: readonly ChatHistoryItem[];
  /** The id of the conversation on screen; its row gets a check mark named `currentLabel`. */
  activeId: string | null;
  currentLabel: string;
  /** Shown instead of the list while `items` is empty, e.g. "No conversations yet." */
  emptyText: string;
  /** Shown instead of the list while `loading`. */
  loadingText: string;
  loading: boolean;
  onSelect: (id: string) => void;
  className?: string;
}

/**
 * A button that opens the list of earlier conversations: a grid list, so the arrow keys move between rows and Enter
 * or a click chooses one. Choosing a row calls `onSelect` and closes the list.
 */
export function ChatHistory({ trigger, label, items, activeId, currentLabel, emptyText, loadingText, loading, onSelect, className }: ChatHistoryProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className={`relative ${className ?? ''}`}>
      <Popover isOpen={open} onOpenChange={setOpen}>
        <Button variant="ghost" aria-label={label} className="h-auto min-h-0 w-full min-w-0 justify-center rounded p-1 text-muted max-md:min-h-10 max-md:min-w-10">
          <span title={label} className="flex w-full min-w-0 items-center justify-center">
            {trigger}
          </span>
        </Button>
        <Popover.Content placement="bottom end" className="kit-chat-history data-[exiting=true]:animate-none">
          <Popover.Dialog aria-label={label} className="outline-none">
            {loading || items.length === 0 ? (
              <p className="kit-chat-history__note">{loading ? loadingText : emptyText}</p>
            ) : (
              <GridList
                aria-label={label}
                items={items}
                className="kit-chat-history__list"
                onAction={(key) => {
                  onSelect(String(key));
                  setOpen(false);
                }}
              >
                {(item) => (
                  <GridListItem id={item.id} textValue={item.title} className="kit-chat-history__item">
                    <span className="kit-chat-history__title">{item.title}</span>
                    <span className="kit-chat-history__meta">
                      {item.id === activeId && <Check size={14} aria-label={currentLabel} role="img" />}
                      {item.meta}
                    </span>
                  </GridListItem>
                )}
              </GridList>
            )}
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
    </div>
  );
}
