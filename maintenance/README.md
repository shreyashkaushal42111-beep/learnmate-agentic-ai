# Refresh the university library

Run from the repository root using Python 3.13 and `requests`. Keep raw snapshots outside the public site. The example assumes an existing `../working` directory.

```sh
python maintenance/discover.py ../working/university-links.ndjson
python maintenance/sitemaps.py ../working/university-links.ndjson ../working/sitemaps.ndjson
python maintenance/curate.py ../working/university-links.ndjson ../working/sitemaps.ndjson
python build_site.py
node --test tests/web.test.mjs
```

Discovery follows public academic links on institutional domains. It checks robots rules, limits requests and reads university-listed sitemaps where the main pages have no documents. Reusing an intermediate filename resumes the scan. Start with new files for a full refresh.

Each JSON Lines record contains a host, portal pairs and document rows. Each document row contains the candidate type, title, source URL and discovery page. Additional reviewed snapshots can be passed to `curate.py`. The first release includes a supplemental scan of exam and library portals. Results change with website availability.

The website serves exactly 100 JSON files under `web/india`, partitioned by the last two digits of the university ID. Review changes, source domains, academic years and schemes before publication. Check independent resources in `archive-guides.json` separately. They cannot be used as input to the automatic reader. Automated checks verify metadata and application behaviour. They cannot establish every PDF’s accuracy.
