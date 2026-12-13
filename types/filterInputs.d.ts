// Type stub only; the real filter-input types live in the app.
export type FilterOption = { label: string; value: string };
export type Filters = Record<
  string,
  {
    type: string;
    label: string;
    // Picker/Text: string; Checkbox: string[]; Switch: boolean.
    value: any;
    options?: FilterOption[];
  }
>;
export declare const FilterTypes: {
  Picker: string;
  Checkbox: string;
  Switch: string;
  Text: string;
  XCheckbox: string;
};
