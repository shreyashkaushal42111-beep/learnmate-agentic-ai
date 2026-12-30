# LearnMate

**[Open LearnMate](https://shreyashkaushal42111-beep.github.io/learnmate-agentic-ai/)** · [Run locally](#start-locally)

LearnMate turns a project goal into an eight-week study plan. Choose a starting level or take a short assessment, pick a project and set aside 15, 30, 45 or 60 minutes per session. Each lesson includes a worked idea, a practical exercise and a question to answer from memory.

## Pick up where you left off

1. Open [LearnMate](https://shreyashkaushal42111-beep.github.io/learnmate-agentic-ai/) and select **Sign up** or **Log in**. Choose **Continue with Google** and pick your Google account. The first sign-in creates your LearnMate account. Use the same Google account on your other devices. Email and password are also available.
2. Create a plan or open **My plans**. Signed-in changes to your plans, notes, completed topics, session length, project exercises and review dates sync automatically. Wait for **Synced** before closing the tab.
3. Already have plans in this browser? Select **Import guest plans**, check your own plans and choose **Copy selected plans**. This copies their current progress into your account once. The guest originals stay on this device. Future edits to the guest copies stay local.

**Already using a password?** Log in as usual, open **Account** and choose **Link Google**. Choose your own Google account. It will have access to your existing plans without copying them. If Google already belongs to a different LearnMate account, the workspaces stay separate. **Forgot password?** sends a reset link for email accounts.

You can also start as a guest. Guest data stays in this browser and is lost if you clear site data. You can download your roadmap as a PDF from **Plan**.

## Sync the desktop app with your phone

1. [Start the desktop app](#start-locally) and open [LearnMate on localhost](http://localhost:8501/). Choose **Connect Google** on a trusted personal computer.
2. Check the Google account and the number of local plans. Choose **Enable sync** once. This links the whole SQLite workspace to one account, so only connect a database containing your own plans.
3. Open the [web app](https://shreyashkaushal42111-beep.github.io/learnmate-agentic-ai/) on your phone and sign in with that same account. Find your plans in **My plans**. Previously imported plans keep their IDs and progress.

While connected, both apps automatically exchange new plans, lesson notes, progress, review schedules, session lengths and exercise changes. The desktop saves locally when offline and catches up when you reconnect or reopen the app. Wait for **Synced** before switching devices. No repeated file imports are needed.

The desktop remembers your sign-in in that browser. **Sign out** pauses sync and leaves the local copy on the computer. Clearing browser data or switching browsers requires signing in again. Use a separate database for another learner.

### Optional manual transfer

From the desktop project directory, export a private snapshot to a new file outside the repository.

```sh
python export_plans.py --database learnmate.db --output ../learnmate-private.json
```

Sign in to the live app and open **Account → Import desktop plans**. Select your file, check the destination email and the counts, then confirm. Only import a database containing your own profiles. The app checks the saved data against the file. Repeating the import keeps existing cloud plans and never replaces newer work.

The snapshot includes original weeks, custom topics, exercises, project details, feedback, notes and progress. Find imported plans under **My plans** and read their notes under **Review**. Older versions without a session length default to 30 minutes. Previously completed topics without a review date remain complete without adding overdue reminders.

The file is a one-time snapshot. To keep the desktop in sync, follow the connection steps above. Keep the export private and remove it after verification.

## Start locally

Use Python 3.11–3.13 from the project directory.

```sh
python -m venv .venv
# Windows PowerShell
.venv\Scripts\Activate.ps1
# macOS or Linux
# source .venv/bin/activate
python -m pip install -r requirements.txt
python -m streamlit run app.py --server.address 127.0.0.1 --browser.serverAddress localhost
```

Open [LearnMate](http://localhost:8501/). On Windows, double-click **Start LearnMate.cmd** after installing the dependencies. Planning, assessment, coaching and review all run on your device without API keys or external inference. Reference links open external resources.

## Learn and practise

The dashboard shows the current week, course completion and topics finished in each week. Select a week to open its lessons. Start or pause the focus timer for a study session. The timer belongs to the current tab and never marks a lesson complete. Use **My plans** to search by project or subject and **Review** to search lesson notes.

- **Today** opens the next unfinished topic. Study the explanation, try the activity and compare your answer with the example. Notes save when you leave the text box.
- **Plan** lets you search weeks, open a specific lesson, check or undo progress and download a PDF of your current roadmap.
- **Review** shows your notebook and recall cards. Finishing a topic schedules the first review for tomorrow. A successful review schedules another after three days, then seven days. A missed card returns the next day. Ratings are self-assessments.
- **AI Tutor** answers in English or Hindi. Choose **Auto language** for English, Hindi or Hinglish questions. Open **Adjust my plan** to change unfinished project tasks yourself.

### Ask a study question

Open a plan and choose **AI Tutor → Enable AI**. The first setup downloads about 533 MB of model weights per browser and site. Use Wi-Fi and keep the tab open. Each verified piece is cached where storage permits. Reopening after clearing site data may require a fresh download. The first answer can take a little longer on a phone or a device without a supported GPU.

Try “Explain my notes using a new example”, “मेरे नोट्स के हिसाब से यह कैसे काम करता है?” or “What is a weighted average?”. You can ask follow-up questions, pause generation with **Stop**, or choose **Clear chat**. Turn **Use notes** off to start a fresh conversation without lesson notes. Progress and next-step questions work without downloading a model.

The tutor uses [Qwen3.5 0.8B](https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF) locally through [Wllama](https://github.com/ngxson/wllama). It selects relevant excerpts from the open plan, including up to three short notes. Questions and chat history are never sent to an AI service or stored in the synced plan. Your signed-in plans and notes still sync as usual. Changing plans or signing out clears the conversation. The AI can make mistakes, especially on complex topics. Verify important answers with course materials.
- **My plans** opens saved profiles or starts another plan. A short identifier distinguishes profiles with the same name.

There are 140 lessons across Frontend Development, Data Science, UI/UX Design, Cloud Computing and Cybersecurity. Each subject has beginner, intermediate and advanced plans. The weekly structure is a guide. Each topic can take more than one session.

## Data and privacy

The live app uses Firebase Authentication for Google and email sign-in and Cloud Firestore for account data. Each account can read and write only its own plans under `users/{uid}/plans/{planId}`. LearnMate requests no additional Google permissions for Drive, Gmail or contacts. A sign-in lasts for the browser tab session. Use **Account → Log out** on shared devices. Chat messages stay in memory. Personal notes are excluded from the plan PDF.

Keep the tab open during a connection outage so pending changes can sync after reconnection. Edits to different lessons are saved separately. If two devices edit the same note, the last saved edit wins.

In the local Streamlit app, SQLite stores profiles, plans, feedback, notes and review dates in `learnmate.db`. Set `LEARNMATE_DB` to use another file. The app creates missing tables on startup. Existing plans keep their original topics. Custom topics without a matching lesson use the saved weekly exercise and a general recall prompt. Chat messages are session-only.

The local app is a personal workspace. Anyone with access to the same running installation can open the saved profiles. Keep the server local and keep the database out of Git. Stop the app before copying the database for backup.

## Project structure

| File | Responsibility |
| --- | --- |
| `app.py`, `style.css` | Streamlit interface and responsive layout |
| `desktop_component.py`, `desktop_client.js`, `desktop_sync.py` | Google sign-in on localhost, live snapshots and SQLite reconciliation |
| `study.py` | Session timing, plan structure, topic lookup and review queues |
| `data/courses.json`, `data/lessons.json` | Ordered subjects, projects and lesson cards keyed by topic title |
| `agent.py` | Placement, coaching and project adjustments |
| `web/tutor.js`, `web/tutor.css`, `static/` | Shared bilingual tutor, note selection, model verification and browser inference |
| `memory.py`, `roadmap_pdf.py` | Local progress, notes, review scheduling and PDF downloads |
| `build_site.py`, `web/` | Browser app and public curriculum export for GitHub Pages |
| `web/account.js`, `web/cloud.js`, `web/sync.js` | Sign-in, account switching, selective imports and per-plan sync |
| `firestore.rules` | Database access and validation rules |

Run `python -m unittest discover -s tests -v` to check curriculum coverage, saved progress, review scheduling, coaching, local planning and the Streamlit workflow with a temporary database.

## Web deployment

On each push to `main`, [GitHub Actions](.github/workflows/pages.yml) runs the Python tests, builds the browser app and checks it with Node.js 24. GitHub Pages publishes only the files in `_site/` after the checks pass.

For your own deployment, create a Firebase web app and enable Email/Password and [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin) in Authentication. Set the app name and support email. Add your site's hostname under **Authentication → Settings → Authorized domains**. Replace the public web configuration in `web/cloud.js` with your project's identifiers and update the `frame-src` origin in `web/index.html` to match your Firebase auth domain.

Create a Firestore database in production mode and publish [the access rules](firestore.rules) in the Firestore console. Keep private credentials and service account files out of the site. Rules are published separately from the Pages workflow.

To preview the build locally, run these commands and open [the web app](http://127.0.0.1:8514/). Sign-in connects to the configured project, so use a separate project for testing.

```sh
python build_site.py
node --test tests/web.test.mjs
python -m http.server 8514 --bind 127.0.0.1 --directory _site
```

## Further reading

Lessons link to reference material including [MDN](https://developer.mozilla.org/en-US/docs/Learn_web_development), [React](https://react.dev/learn), [pandas](https://pandas.pydata.org/docs/getting_started/intro_tutorials/index.html), [scikit-learn](https://scikit-learn.org/stable/user_guide.html), [W3C accessibility guidance](https://www.w3.org/WAI/tips/designing/), [GOV.UK user research](https://www.gov.uk/service-manual/user-research), [AWS](https://aws.amazon.com/getting-started/) and [NIST](https://www.nist.gov/cyberframework).

## License

MIT.
