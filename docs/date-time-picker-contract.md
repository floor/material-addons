# Date-time picker contract proposal

## Value and editing

The public value is a string in `YYYY-MM-DDTHH:mm` format or `null`.
For example, `2026-03-08T02:30` means March 8 at 02:30 local wall time.
Use a four-digit Gregorian year from 0001 through 9999, a valid calendar day,
and 24-hour time from 00:00 through 23:59. The public format has minute precision.
Reject invalid programmatic writes before changing the current state.

The date and time can be entered or cleared independently. The public value
is `null` while both parts are empty, either part is missing, or a part is invalid.
Keep incomplete or invalid edits visible so the user can correct them. Clearing
or invalidating a part makes any previous complete value unavailable immediately.
Canceling either picker discards that picker's unconfirmed edits and keeps the
value of the two fields as it was before opening it.

The value is local calendar and clock data. It carries no timezone, offset,
or implied UTC conversion. The same fields produce the same string in every
timezone. Daylight-saving gaps and repeated clock times remain valid wall-time
values. Any conversion to an instant belongs to the caller.

## Forms

| State | Constraint validation when enabled | Form data |
| --- | --- | --- |
| Complete and valid | Valid | One entry under the configured `name` with the canonical string |
| Both parts empty and optional | Valid | Omitted |
| Both parts empty and required | Invalid | Omitted |
| Partial or invalid | Invalid, even when optional | Omitted |
| Disabled | Excluded from validation | Omitted |

An absent or empty `name` omits the entry. The wrapper owns the one successful
named control. The date and time controls have no submission names of their own.
Apply pair-level validation to a focusable visible field so native form submission
can report an error and direct the user to the missing or invalid part. The
omission rules also apply when callers construct `FormData` directly, which
does not run constraint validation.

Disabled state includes disabled fieldset inheritance. Disabled controls retain
their value, prevent editing and picker activation, and close an open picker
without committing its draft. Re-enabling restores the retained state.

A native form reset restores the configured initial value, or both empty parts
if the initial value was `null`. It discards partial and unconfirmed edits,
closes open pickers, and clears displayed errors without firing user change
events. Reset preserves the current disabled state and respects a canceled
reset event. Restored required fields still follow the validation table.

## Core picker reuse

The package supports `material@^3.15.1`. Its pinned `3.15.1` peer exports
`createDatePicker` from `material/components/datepicker` and
`createTimePicker` from `material/components/timepicker`. Both subpaths
resolved and their declarations typechecked.

Use the Date picker in single-date mode for calendar selection. Its value
and committed change payload carry a `Date | null`. Read only the local
calendar fields at that boundary. Keep civil date text authoritative for
typed edits, including days that cannot round-trip through the host's local
`Date` representation. Use the Time picker at minute precision with
`format: "24h"` and `showSeconds: false`. Read its confirmed `HH:mm`
string and keep the wrapper's empty state separate from any initial time
displayed by the core picker. The wrapper combines the two civil values.
It uses native scrolling and the existing Material peer.
