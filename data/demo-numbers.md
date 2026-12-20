# Demo sign-in numbers

Responder screens sign in with a **mobile number and a one-time code (OTP)**. There are no passwords.

- These are **fictional numbers. No SMS is sent.**
- In demo mode the 6-digit code is shown on screen after you press "Send OTP".
- A real deployment sets `OTP_DEMO_SHOW_CODE=0` and sends the code through an SMS provider.
- Witnesses never sign in.

| Role | Mobile number |
|---|---|
| Presenter (opens every role screen) | +91 99999 00000 |
| Volunteer | +91 99999 00001 |
| 108 desk | +91 99999 00002 |
| Hospital (SCB Cuttack) | +91 99999 00003 |
| District office | +91 99999 00004 |

Codes last 5 minutes, work once, and die after 5 wrong tries. At most 5 codes per number per 10 minutes.
