# LearnMate

LearnMate turns a project goal into an eight-week study plan. Choose a starting level or take a short assessment, pick a project and set aside 15, 30, 45 or 60 minutes per session. Each lesson includes a worked idea, a practical exercise and a question to answer from memory.

## Start locally

Use Python 3.11–3.13 from the project directory.

```sh
python -m venv .venv
# Windows PowerShell
.venv\Scripts\Activate.ps1
# macOS or Linux
# source .venv/bin/activate
python -m pip install -r requirements.txt
python -m streamlit run app.py --server.address 127.0.0.1
```

Open [LearnMate](http://127.0.0.1:8501/). On Windows, double-click **Start LearnMate.cmd** after installing the dependencies. The course library runs locally without credentials, a model download or an internet connection. Reference links open external resources.

## Learn and practise

- **Today** opens the next unfinished topic. Study the explanation, try the activity and compare your answer with the example. Notes save when you leave the text box.
- **Plan** lets you search weeks, open a specific lesson, check or undo progress and download a PDF of your current roadmap.
- **Review** shows your notebook and recall cards. Finishing a topic schedules the first review for tomorrow. A successful review schedules another after three days, then seven days. A missed card returns the next day. Ratings are self-assessments.
- **Coach** explains course topics, suggests practice and identifies your next step. In library mode it looks up content in your plan. With IBM Granite enabled it can answer free-form questions using your study context. Confirm changes before applying them to unfinished project tasks.
- **My plans** opens saved profiles or starts another plan. A short identifier distinguishes profiles with the same name.

There are 140 lessons across Frontend Development, Data Science, UI/UX Design, Cloud Computing and Cybersecurity. Each subject has beginner, intermediate and advanced plans. The weekly structure is a guide. Each topic can take more than one session.

## Data and privacy

SQLite stores profiles, plans, feedback, notes and review dates in `learnmate.db`. Set `LEARNMATE_DB` to use another file. The app creates missing tables on startup. Existing plans keep their original topics. Custom topics without a matching lesson use the saved weekly exercise and a general recall prompt. Chat messages are session-only.

This is a personal workspace. Anyone with access to the same running installation can open the saved profiles. Keep the server local and keep the database out of Git. Stop the app before copying the database for backup.

## Optional IBM watsonx.ai

Install `python -m pip install -r requirements-ai.txt`. Use a local `.env` file and restart the app.

```dotenv
USE_MOCK=false
WATSONX_API_KEY=your_api_key
WATSONX_PROJECT_ID=your_project_id
WATSONX_URL=https://us-south.ml.cloud.ibm.com
GRANITE_MODEL_ID=ibm/granite-4-h-small
```

Use an endpoint and chat model available in your IBM project. With both credentials configured, the first semantic retrieval can download the sentence transformer and build a Chroma index. Assessment answers, study context, chat and feedback can be sent to IBM. Private lesson notes are excluded from prompts. Set `USE_MOCK=true` to force library mode even if credentials are present.

The ordered curriculum supplies every topic. Retrieval and Granite personalize project tasks, with the local course available if generation fails. An invalid model response during revision leaves the saved plan unchanged.

## Project structure

| File | Responsibility |
| --- | --- |
| `app.py`, `style.css` | Streamlit interface and responsive layout |
| `study.py` | Session timing, plan structure, topic lookup and review queues |
| `data/courses.json`, `data/lessons.json` | Ordered subjects, projects and lesson cards keyed by topic title |
| `agent.py`, `mock_responses.py` | Placement, coaching and project adjustments |
| `rag_utils.py` | Optional semantic retrieval with Chroma and SentenceTransformers |
| `memory.py`, `roadmap_pdf.py` | Local progress, notes, review scheduling and PDF downloads |

Run `python -m unittest discover -s tests -v` to check curriculum coverage, saved progress, review scheduling, coaching, model error handling and the Streamlit workflow with a temporary database.

## Further reading

Lessons link to reference material including [MDN](https://developer.mozilla.org/en-US/docs/Learn_web_development), [React](https://react.dev/learn), [pandas](https://pandas.pydata.org/docs/getting_started/intro_tutorials/index.html), [scikit-learn](https://scikit-learn.org/stable/user_guide.html), [W3C accessibility guidance](https://www.w3.org/WAI/tips/designing/), [GOV.UK user research](https://www.gov.uk/service-manual/user-research), [AWS](https://aws.amazon.com/getting-started/) and [NIST](https://www.nist.gov/cyberframework).

## License

MIT.
