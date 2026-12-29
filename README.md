# MSCI App development handoff

The church name displayed in the app is MCCI. MSCI App is the Codex project folder. Use this folder for ongoing church app work. The personal blog in Project 1 is separate.

Open index.html for the public welcome page. welcome.css and sunrise.svg provide the responsive navy, gold and cream design. community.html contains the dashboard, daily verse rotation, news, activities, sermon notes and devotions. Conversation.md preserves the original planning chat.

## Member accounts

Start the local preview from this folder in PowerShell.

    powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\preview.ps1

Open http://127.0.0.1:8000/index.html on this computer. Direct file opening cannot support email callbacks. Stop the foreground server with Ctrl+C.

In Supabase Authentication → URL Configuration, allow http://127.0.0.1:8000/index.html as a redirect URL. For deployment, set Site URL to the public HTTPS site and allow its exact /index.html URL. Keep email confirmation enabled. Check email delivery settings before inviting members.

Test with an inbox you control. Register, confirm the email, save an activity, log out, log in on another device and verify the saved activity. Request a password reset and follow the email link to set a new password. Local links must open on the computer running the preview.

The browser uses supabase-js 2.99.2 and a publishable key. Never put private keys here. Full name and saved activity titles are user-editable Auth metadata. They do not establish verified church membership or permissions. Keep titles unique and stable until events have database IDs. The old demo profiles are ignored. Content is still sample data.
