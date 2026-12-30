# Church Connect development handoff

Church Connect is the Codex project folder. The production site is https://brunokoomson.github.io/Church-Connect/ and the repository is https://github.com/brunokoomson/Church-Connect.

The live Supabase project was renamed in place. Its project ID and authentication accounts are unchanged. The private schema is church_connect_private and the profile table is public.church_connect_profiles. The one-time rename-church-connect.sql migration has already been applied. Do not run it against a new installation. The legacy API aliases, redirect repository and dormant sender are retained for compatibility. Only church-connect-push is scheduled.

For an existing home screen installation, open the new site and add it to the home screen. Enable push in the new installation and verify a test before retiring the old shortcut.

Open index.html for the public welcome page. welcome.css and sunrise.svg provide the responsive navy, gold and cream design. community.html contains the dashboard, daily verse rotation, news, activities, sermon notes and devotions. Conversation.md preserves the original planning chat.

## Member accounts

Start the local preview from this folder in PowerShell.

    powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\preview.ps1

Open http://127.0.0.1:8000/index.html on this computer. Direct file opening cannot support email callbacks. Stop the foreground server with Ctrl+C.

In Supabase Authentication → URL Configuration, allow http://127.0.0.1:8000/index.html as a redirect URL. For deployment, set Site URL to the public HTTPS site and allow its exact /index.html URL. Keep email confirmation enabled. Check email delivery settings before inviting members.

Test with an inbox you control. Register, confirm the email, save an activity, log out, log in on another device and verify the saved activity. Request a password reset and follow the email link to set a new password. Local links must open on the computer running the preview.

The browser uses supabase-js 2.99.2 and a publishable key. Never put private keys here. Profiles use member-profiles.sql. Saved sample activities use their titles and published events use their IDs. Profile fields and Auth metadata never grant permissions.

## Administration

1. In the Church Connect project SQL Editor, run administration.sql once after member-profiles.sql. It creates a private schema, membership decisions, content, audit records and four authenticated RPCs. Existing accounts initially have pending member status. No Auth account or profile is replaced.
2. In Authentication → Users verify the intended owner's confirmed email and copy the User UID. In a new SQL Editor query paste first-admin.sql, replacing PASTE-YOUR-USER-UID-HERE with that UUID inside the quotes. Run once. Never use an unverified name to choose the owner.
3. Refresh community.html while signed in as that user and open Administration. If an older preview server is still running, restart the preview to load the expanded file list. The Church Connect desktop shortcut launches preview.ps1.
4. In Members, approve confirmed accounts and promote trusted approved members as needed. Administrators can manage each other but cannot demote themselves. Demote before suspending another administrator. Suspension removes private feed access, while sign-in, personal profile and public samples stay available. The directory exposes names, emails, signup dates and account status to administrators, not private photos, dates of birth or phone numbers.
5. Publish from Announcements, Events, Sermons, Devotionals or Notifications. Notifications are in-app messages. Settings are for the approved community header and footer. Use trusted HTTPS URLs for externally hosted logos, thumbnails and YouTube links. The browser will request images from those hosts. Service and event times use Europe/London. Dates describe content and do not delay publication.
6. The community feed refreshes on page load, return to the tab and once per minute while visible. Archive removes an item from the feed. The audit view shows the latest 150 actions. Use Refresh for the latest admin data.

## Member roles and sharing

Administrators can select Members, find a verified account, approve it if necessary, then select Make admin. Confirm the account before granting access. The member can refresh the community page to see Administration. Change to member removes administrator privileges. Administrators cannot change their own role.

Share is available on event, sermon and devotional cards and in the reader. Public event shares include the title, date and venue. Links for restricted content include a generic invitation and require an approved account to read the post. Shared links open the hosted app, including when copied from the local preview. The production address is set in content.js. Run node test-sharing.mjs to verify link and privacy behaviour.

## Admin images

In Administration → Settings → Edit settings, the church logo appears for approved members. The header background appears on both the public homepage and the community banner. Choose a wide photo and keep its focal point near the centre. Clear image and save to restore the original background.

Announcements, events and sermons also support Choose from device and Use image URL. The browser resizes uploads before saving. HTTPS links must point directly to a usable image. Uploaded images follow the visibility of the saved post. The church-connect-images.sql migration runs after the news and administration setup. It stores uploads separately from the feed and removes replaced files in the same transaction as the post update.

## Installed app

Open https://brunokoomson.github.io/Church-Connect/ while connected. Use Install Church Connect in Android Chrome, or Share → Add to Home Screen in iPhone Safari. Launch the icon online once and allow the homepage to finish loading. After the service worker installs, offline navigation shows a reflection and up to three public announcements and three upcoming events from the last successful homepage refresh. Saved updates are displayed for up to seven days. Member content and account actions require a connection.

The GitHub Pages source is the gh-pages branch. Publish only the website assets, including the manifest, three PNGs, offline.html, pwa.js and sw.js. Increment the cache version in sw.js for changed offline files. Run make-icons.ps1 to regenerate the cross and open-book icons.

### Push delivery

The app owner confirmed three tests on an installed iPhone on 30 December 2026. Offline reading opened without a connection, a push arrived while the app was in the background, and tapping the notification opened the notification centre. Android device testing remains unconfirmed.

The existing Church Connect project already has the church-connect-push Edge Function and church-connect-push.sql installed. Keep legacy JWT verification off for this function only. The scheduler sends its own credential, validated in the private dispatch routine. Never copy signing keys, scheduler credentials or a service key into the website. The scheduler URL in the SQL is project specific. Pause dispatch with the Supabase Cron job named church-connect-push.

Approved members opt in separately on each device via Notifications → Push notifications on this device → Enable push. Request a test and lock the phone. The cron job checks every minute. It uses the saved categories and London service schedule, skips read alerts and limits retries. No past posts are sent at enrolment. A test goes only to its requesting device. Signing out unsubscribes the browser. To remove the server registration immediately, turn off push before signing out.

Run node test-pwa.mjs and node test-notifications.mjs. The PostgreSQL tests in test-admin.mjs include test-push.mjs. Run deno run --allow-env test-sender.mjs to exercise the encrypted sender with simulated endpoints.

## Notifications

Run church-connect-notifications.sql once in a new Supabase SQL Editor query after the administration setup. Refresh community.html#Notifications. Until then, each member's preferences and read status stay in the current browser. The first sync imports local reads and preserves existing cloud preferences.

Approved members can use the bell to review the last 30 days of posts and upcoming reminders. Opening an alert marks it read. Notification preferences control church messages, news, events, sermons and devotions independently. Muting a category leaves the posts available in their usual section.

Event reminders default to 24 hours before the start. Members can choose 1 hour, 48 hours or Off independently of new event alerts. The community page checks every minute and on return. Reminders expire at the start of the event. Delivery is in-app only.

## Daily devotions

Run church-connect-devotions.sql as a new query after church-connect-news.sql. It updates the member feed while preserving scheduled news. If reinstalling the earlier news script, run the devotions script last. Refresh Administration after installation.

In Administration → Devotionals → Create, enter a title, London date and time, Bible reference with translation, Scripture text, reflection and prayer. Preview and save a draft, publish now or schedule a future reading. Midnight is the default. Choose a different time if the clocks change during that minute. Only one published or scheduled reading per day is allowed. Edit an existing reading to correct it.

Supabase checks the release time when approved members request the feed. Open pages refresh within a minute or when returning to the tab. Today’s Scripture replaces the rotating dashboard verse when the reading becomes available. The public welcome page keeps its own verse. Past published readings appear automatically under Devotions and can be searched by text or date. The admin Archive action withdraws a reading from members.

## Sermon library

Choose Administration → Sermons → Create. Add a title, preacher, sermon date, short description and Bible references. Separate passages with semicolons. Optional fields include series, thumbnail URL, YouTube video and multiline notes. Preview the recording and notes before publishing. A valid URL does not guarantee the video is playable. The YouTube player loads on request, and the external link remains available alongside the notes. Scripture links open Bible Gateway in the KJV.

The existing approved-member feed delivers published sermons. No additional SQL is required. The newest sermon by sermon date appears on the community home page. The Sermons tab supports search by text, notes and references plus preacher, series and date filters. The member restriction applies to the app. External videos and images have their own sharing settings. Run node test-sermons.mjs to check link validation and community script syntax.

## Services and events

Administration → Events → Create publishes one date at a time. Enter a brief description for visitors and members. Start and end use London time, including British Summer Time. Avoid ambiguous or skipped minutes on clock-change days. Preview before publishing. Editing or archiving a series affects every date. Add an optional HTTPS image URL and a street address for Google Maps directions.

Events default to approved members. For public events run church-connect-events.sql as a new Supabase query after administration setup and refresh the dashboard. Choosing Public exposes the event description, venue, address, image URL and schedule to anyone. The homepage shows the next three public dates. Activities shows all upcoming dates, including services in progress, and filters for services or saved dates.

View details opens the description, time, venue and Get directions link. Run node test-events.mjs to check event dates and UK clock changes.

## News and announcements

Run church-connect-news.sql in the Supabase SQL Editor after the administration setup. Refresh the dashboard. The script retains existing posts and accounts. Existing news without a public audience remains for approved members only.

In Administration → Announcements, select Create, enter the title and message, choose a category and optionally add an HTTPS image URL. Feature a post to place it ahead of ordinary news. Preview and save a draft or confirm publication. Choosing Public makes the message and image visible to anyone. The welcome page shows up to three public announcements. All news opens the searchable list with category filters.

Leave the publication time blank for immediate publication. Scheduled announcements use London time. PostgreSQL checks the release time whenever the feed is requested. A nonexistent spring clock time is rejected and an ambiguous autumn time uses standard time. The Admin list estimates scheduled status using the device clock. Refresh for current counts.

For an isolated permissions regression test, install @electric-sql/pglite 0.3.14 as a development dependency and run node test-admin.mjs from this directory. Tests use fictional accounts in memory and never connect to Supabase.
