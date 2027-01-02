# LearnMate

**[Open LearnMate](https://shreyashkaushal42111-beep.github.io/learnmate-agentic-ai/)** · [Run locally](#start-locally)

LearnMate helps students beyond Class 12 turn a degree, exam or career goal into a study routine. Describe your situation by voice or text. Bring a roadmap from a teacher, a video or a university syllabus, or build one with the AI tutor. Use the same plans on mobile and desktop.

## Start with your own course

- Choose **University plan**. Enter the university, course or branch, and semester. Review the curriculum, remove electives you do not take, then check the draft before saving. Use **Personalise my plan** to explain your background, current study material and difficulties by voice or text. With an existing plan, start from **My plans → Create another plan**.
- Choose **Talk it through** and describe your degree, semester, prior knowledge, resources and sticking points. **Find my starting point** asks follow-up questions. They are optional. **Build plan now** takes you straight to an editable draft.
- Choose **Use my roadmap** to paste a sequence from a teacher or a video, or open a text or Markdown file. Mark topics you already know with `[x]`. **Add AI practice** adapts the exercises and preserves the original order and prior learning. **Preview my roadmap** works without AI. Save the source under **Where you study now**.
- Set a target date to see the study time available at one session per day. The dashboard tracks the topics you need to finish today, your streak and the last 28 days of activity. Prior learning counts towards completion but does not extend your streak. Use **Syllabus & PYQs** to return to your saved semester materials.
- Each lesson has a **Quick quiz & assignment** option. Check your answers, ask for a worked explanation of mistakes and download the assignment or the marked quiz as a PDF. Practice questions are generated on demand and labelled separately from past exam papers.

## University coverage in India

Use **University plan** to search for a course, branch or paper code within an institution. The library handles Roman numerals and semester ranges. **Read syllabus** opens eligible public PDFs without an upload. When a single semester-specific title matches, LearnMate can suggest the subjects and draft a plan. Otherwise choose a document and confirm the relevant lines. Check the academic year and regulation before studying.

Choose **View or print subject list** for any indexed semester. The page opens the saved subject names and codes even when the original university PDF has moved. You can print the list or save it as a PDF. Five outlines at two universities currently use this fallback in place of unavailable source files.

| Resource | Indexed coverage |
| --- | --- |
| Syllabus links | 29,315 links at 587 institutions |
| Past exam paper links | 38,624 links at 50 institutions |
| Institutions with document links | 615 |
| Additional programme outlines and course pages | 1,409 links at 181 institutions |
| Paper listings and semester archives | 31,441 links at 82 institutions |
| Course collections | 2,525 links at 39 institutions |
| Institutions with a university portal or university document | 1,015 |
| Institutions with at least one source, including guides | 1,288 of 1,400 |

Course suggestions draw on document titles at 572 institutions. **Find materials** searches the catalogue. A course with semester numbers has an indexed subject list for those terms. At 49 institutions the catalogue includes both a syllabus or outline and an exam link or collection. These may cover different programmes, terms or batches. Another 112 institutions have no indexed source yet.

For example, select **Bihar Engineering University → BTech CSE → Semester 6** to open the [subject list](https://shreyashkaushal42111-beep.github.io/learnmate-agentic-ai/outline.html#U-1291/BEU_CSE/6) and practise with [Computer Networks papers](https://www.beuconnect.in/pyq/cse/6th-sem/computer-networks). The app matches 102 subjects to exam listings from [BEU Connect](https://www.beuconnect.in/pyq), an independent archive. Check your branch and intake year before using a listing. Some external repositories, including the National Digital Library of India, may require sign-in.

**Revision from past papers.** When no subject list is available, **Build a revision plan** can use topics from matching GKPad listings. This option needs at least two different topics from the same course, semester and archive page. Check the proposed topics against your current syllabus. For example, [Visva-Bharati’s syllabus archive](https://dspace.vblibrarynetwork.in/jsp/handle/123456789/18) and [exam archive](https://dspace.vblibrarynetwork.in/jsp/handle/123456789/17) let you compare different editions.

**Exam preparation.** Use the subject name or paper code, then narrow the results by year. Links include [Uttarakhand Open University](https://www.uou.ac.in/old-question-papers), [CES College](https://cescollege.ac.in/question-papers/), [KVA DAV College](https://www.kvadav.ac.in/infrastructure/library/old-question-papers/) and [My Student Library](https://www.mystudentlibrary.in/free). The [NIT Arunachal student archive](https://pyq.nitap.ac.in/papers) lists branch and semester details. [Shishya](https://shishya.in/university-question-papers) groups papers by course. [GKPad](https://www.gkpad.com/university-papers/) links lead to independent listings and may require an extra step to open the paper. Each supplementary record identifies its university, college or independent provider. A collection can include several papers. Verify the code, date and scheme on the paper.

**Planning without an upload.** When an exact semester list is unavailable, the planner can suggest reference topics from 18 curricula covering 106 semester outlines. These include [UGC commerce](https://www.ugc.gov.in/pdfnews/1805048_Final-B.-Com.pdf), [the AICTE draft BCA curriculum](https://suniv.ac.in/docs/BCA%20NEP%20Syllabus%202024.pdf) and [PCI pharmacy](https://pci.gov.in/en/syllabus-bachelor-of-pharmacy-b-pharm-2026-as-per-nep-2020/). State-specific references appear only in the relevant state. Select **Use these topics**, compare them with your course and add electives. **Draft a general plan with AI** provides a separate option for other courses without claiming a university match.

These are metadata counts, including different editions. They do not guarantee every link works, every exam is authentic or every semester is available. Some institutions only have a scoped search. Guides from [University Paper India](https://universitypaperindia.com/university-exam-question-papers/), [GKPad](https://www.gkpad.com/university-papers/) and [Shishya](https://shishya.in/university-question-papers) are labelled separately and never used as automated document sources.

The reader sends only the institution ID and catalogue position to the Cloudflare Worker. It resolves the PDF against the published directory. Cloudflare AI may receive public course lines to identify subjects. It selects line numbers so the text stays tied to the source. The reader accepts accessible text PDFs up to 12 MB. Scans, restricted sites, redirects or complex tables may require an alternate edition or typed subject names. See [index maintenance](maintenance/README.md).

The directory includes 1,400 university entries in 34 states and union territories. It uses names, institutional domains and IDs from an [AISHE directory snapshot](https://github.com/arpitagarwala/indian-institutions-data/blob/main/data/json/universities.json). Confirm the current institution at the [AISHE directory](https://dashboard.aishe.gov.in/hedirectory). Directory coverage and document coverage differ.

- **Indexed subjects** cover 456 programmes and 2,328 programme–semester combinations across 125 institutions, including [IIT Palakkad](https://cse.iitpkd.ac.in/btech-curriculum-2022/), [IIT Goa](https://iitgoa.ac.in/AcademicCurriculum/curriculum.php?br=CSE&year=2018), [University of Delhi](https://academicaffairs.du.ac.in/syllabi/), [IGNOU](https://www.ignou.ac.in/schools/ODL/programmes/0), [Anna University](https://cac.annauniv.edu/aidetails/revision_ai_ug_cands_2025ft.html), [VTU](https://vtu.ac.in/pdf/2022_3to8/38csesch.pdf) and AKTU. Some lists include only core papers or certain years. Check the regulation and source. AKTU references include [Student Toolkit](https://studenttoolkit.in/aktu/syllabus/btech/cse/2nd-year), a college curriculum and a third-party paper archive.
- **Past papers** match the university and course code or a semester collection. The app identifies broader departmental archives separately. For other courses, it shows related document titles, institutional portals and clearly labelled searches when available. The directory contains links, not copies of university materials.
- **Optional local files** can still be opened from your device. PDFs require selectable text, up to 250 pages and 20 MB. The local file stays on your device. The PDF reader is [PDF.js 6.5.438](https://www.npmjs.com/package/pdfjs-dist/v/6.5.438) under its [Apache licence](web/pdfjs-LICENSE.txt).

Matching uses local public indexes. For an exact match, the online tutor receives the listed subjects, course, university, semester and schedule to draft practice. A personal description is included only after **Apply to my plan**. For a custom list, review the text before **Build from my list**. AI can make mistakes. If it is unavailable, the subject-based schedule still works. **Explain my mistakes** sends only the missed questions, their proposed and chosen answers, course, level, topic and language.

## Study resources

Open **Find a syllabus, past papers or lessons** from the planner, a lesson or AI Tutor. Search by course, paper code, subject or year. The directory links to public documents from [Delhi University](https://www.du.ac.in/index.php?page=nep-ugcf-2022-syllabi), [Anna University](https://cac.annauniv.edu/aidetails/revision_ai_ug_cands_2025ft.html), [IGNOU](https://webservices.ignou.ac.in/Pre-Question/), [GATE](https://gate2027.iitm.ac.in/download) and medical colleges. It stores titles and URLs. Each institution controls availability and may change its links. Check the course code, regulation and academic year before relying on a document.

For other institutions enter a university name, choose **Look up university** and confirm the website. The directory uses [Wikidata](https://www.wikidata.org/) for additional names and websites. The study links open searches for syllabi, past papers, PDFs and alternative lectures. Search results are external and coverage varies.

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

Open a plan and select **AI Tutor**. Type your question or choose **Speak**, record up to one minute, then check the transcript before sending. Use Hindi, English or Hinglish and try follow-up questions. Support for other languages varies. Online answers stream as they arrive. No local AI model or personal API key is required.

For example, ask “Explain this with a worked example” or “मेरे नोट्स में दी हुई बात को सरल भाषा में समझाओ”. Choose **Use notes** to let the tutor use short extracts from this plan. The control starts off and switching it clears the conversation. **Stop** cancels a reply. **Clear chat** removes the conversation. Simple calculations and exact progress queries run locally. Verify important explanations with your course materials.

### Online processing

- The browser sends a question, relevant lesson details and up to two prior exchanges to a [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/platform/data-usage/) endpoint. Enabling **Use notes** allows up to three note excerpts and a short study background. Your Firebase identity and full account database are excluded.
- Clips are sent for transcription when recording stops. Cancel a recording before stopping it to discard the clip. Plain text entry works without microphone access. Leave out private contact details and sensitive information, including patient records.
- The planner sends the study description and optional context you enter when you ask for guidance or a generated draft. The saved roadmap includes study background, sources and goals. The Worker has no database connection. It limits requests per network address and the free service has a shared daily allowance. AI and transcription require internet access.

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
| `web/tutor.js`, `web/online.js`, `worker/` | Study context, speech transcription, streaming replies and hosted AI |
| `web/campus.js`, `campus.py`, `web/papers.json` | Personal roadmaps, activity, quiz, worksheets and resource directory |
| `memory.py`, `roadmap_pdf.py` | Local progress, notes, review scheduling and PDF downloads |
| `build_site.py`, `web/` | Browser app and public curriculum export for GitHub Pages |
| `web/account.js`, `web/cloud.js`, `web/sync.js` | Sign-in, account switching, selective imports and per-plan sync |
| `firestore.rules` | Database access and validation rules |

Run `python -m unittest discover -s tests -v` to check curriculum coverage, saved progress, review scheduling, coaching, local planning and the Streamlit workflow with a temporary database.

## Web deployment

For an independent installation, configure your exact Pages origin in `worker/tutor.mjs`, then run `npx wrangler deploy --config worker/wrangler.jsonc` from an authorized Cloudflare account. Set the resulting HTTPS origin in `web/online.js` and in the content security policy of `web/index.html`. Update the desktop directory URL in `web/campus.js`. Keep credentials outside the repository. Worker releases are separate from the static GitHub Pages workflow.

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
