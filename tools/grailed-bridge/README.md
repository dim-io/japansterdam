# Japansterdam Grailed Bridge

Private Apify Actor, sourced from this directory. Import with
https://github.com/dim-io/japansterdam#main:tools/grailed-bridge

The backend is in api/src/grailed.mjs and the authenticated UI is /admin/#/grailed.
Create a worker token there, copy it into the Actor's encrypted bridgeToken input,
and select **Authenticate Grailed only** in the Actor input. Enter your Grailed
email and password directly in the encrypted Apify fields, never in chat.
Disable **Backend connection test only** and **Browser self-test only** first.
Start one authentication run. It verifies the Japansterdam seller identity and
both seller overviews without claiming jobs or changing inventory. A successful
run reports `authentication: authenticated`. A failed run does not retry the login;
extra verification or changed Grailed controls needs owner attention.

After success, clear the saved password field and disable Authenticate Grailed
only before creating a scheduled task. Normal runs use the saved session and
never try passwords. The named Actor-owned store `japansterdam-grailed-auth-v1`
contains only AES-256-GCM encrypted Grailed session data, protected with the private
bridge token. Rotating that token requires a fresh authentication. No credentials
or raw session state are written to datasets or logs. Apify secret input encrypts
the credentials; old authentication runs retain their encrypted input under your
Apify account's retention policy. Never publish this Actor or share its runs.

An existing Grailed-only Playwright storage state remains supported via the
optional encrypted storageState field. Never commit session data.

First run with readOnly enabled. Enable worker access in Japansterdam only when
the Actor inputs are configured. Link each existing listing to the correct SKU.
The Actor verifies the seller overview belongs to Japansterdam before claiming work.
A missing listing is unknown, and only an ID in the authenticated Sold overview
can mark shop inventory sold.

Read-only runs block draft/removal jobs for manual review. After reviewing the test,
disable readOnly and queue a fresh action from the backend. Expired drafts are
blocked because Grailed may have saved the draft before a timeout.
Completed drafts still need Grailed-specific category, designer, size, origin and
shipping review. The Actor never clicks Publish.

Configure an Apify task with the encrypted input, and optionally a five-minute
schedule. Enter its task ID in Japansterdam to let shop events start the task
through the existing APIFY_TOKEN Cloudflare secret. The backend's existing
five-minute cron retries dispatch. Polling is not instantaneous Grailed sale
notification. Session expiry, changed Grailed pages and account restrictions
require attention in the bridge dashboard.

Deleting a listing is only queued when the shop item is sold, inactive or deleted.
The actor requires owner Edit controls and then the owner Delete flow. This flow
must be tested against a disposable listing before enabling live writes.
Do not test deletion on a stock item.

A real Grailed sale concurrent with a shop reservation is surfaced as a conflict.
The existing checkout reservation remains authoritative until the owner reviews
both transactions. Automatic stock synchronization cannot atomically lock two
independent marketplaces.
