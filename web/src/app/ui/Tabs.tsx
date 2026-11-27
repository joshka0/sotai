import { Tabs as HeroTabs } from '@heroui/react';

/**
 * Small segmented tab strip, as wide as its tabs — round 27's "Access" page (§6) is the first
 * caller (three tabs: People / Matrix / Spaces). It renders the strip only:
 * callers show the selected content themselves. NOT the same component as
 * web/src/tables/ui's own Tabs (a different, zone-scoped build for the tables
 * feature).
 */
export interface TabItem {
  key: string;
  label: string;
  /** Shown muted after the label: "Spaces 13". */
  count?: number;
}

export interface TabsProps {
  items: TabItem[];
  active: string;
  onSelect: (key: string) => void;
  className?: string;
}

export function Tabs({ items, active, onSelect, className }: TabsProps) {
  return (
    <HeroTabs variant="secondary" selectedKey={active} onSelectionChange={(key) => onSelect(String(key))} className={`w-fit ${className ?? ''}`}>
      <HeroTabs.List>
        {items.map((item) => (
          <HeroTabs.Tab key={item.key} id={item.key} className="whitespace-nowrap">
            {item.label}
            {item.count !== undefined && <span className="ml-1.5 text-muted">{item.count}</span>}
            <HeroTabs.Indicator />
          </HeroTabs.Tab>
        ))}
      </HeroTabs.List>
    </HeroTabs>
  );
}
