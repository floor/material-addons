# OTP field

Use a verification-code field to collect a fixed number of ASCII digits. Set `length` from 1 to 12, or use the default of 6. The code is a string, so it keeps any leading zeros.

<!-- example: run, shows "Verification code" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createOtpField } from 'material-addons/components/otp-field';

const form = document.createElement('form');
const code = createOtpField({
  label: 'Verification code',
  name: 'code',
  length: 6,
  required: true,
});

form.append(code.element);
document.body.append(form);
```

The segments frame a single text input with native selection, keyboard editing and paste. The input requests a numeric keyboard and exposes the one-time-code autocomplete hint to supporting browsers.

A nonempty draft must contain exactly the configured number of digits to pass form validation. Invalid or overlong text stays visible so the user can correct it. An empty field is valid unless required.

`getValue()` returns the draft. `setValue()` updates it without dispatching events. Listen for native input and change events on the input. Its disabled and read-only states follow browser behavior, and form reset restores the initial value.
