# Decisions log — huylvu.github.io

2026-07-04 · ai-mind course review · Chốt: (1) 5 PDF cũ (8-module, EN-only, mồ côi) hồi sinh thành manual chính thức đồng bộ 13-part song ngữ; KHÔNG xoá ảnh visual-*/cover-* mồ côi — nén lại và tái dùng cho manual + homepage card; (2) web app sửa 4 nhóm: quick wins (nén ảnh, lazy load, OG meta, fix scenarios part-04, overflow 390px, numbering, lang) + chuyển 42 library records sang {en,vi} + accessibility (keyboard part-cards, aria-live/focus simulator, modal inert) + featured card trên trang chủ. · Lý do: audit 2 tầng phát hiện PDF lệch hẳn site sống (8-module EN vs 13-part bilingual), 68% library không có tiếng Việt, CTA enroll chết, ảnh 2–3.4MB/tấm không lazy. · Còn mở: URL form đăng ký thật (nút enroll), số phận new_idea/index.html.
2026-07-05 · manual revival · Chốt cấu trúc: 3 tài liệu (Course Manual ch-00–10 · Lab Book lab-00–10+capstone · Instructor Guide gồm part 11–12 + sessions S1–S8 + 5 rubric + appendix nguồn); MAP.md là bảng đếm duy nhất; nguồn markdown song ngữ ở docs/ai-mind/src/, build 6 PDF (3 doc × EN/VI) thay 5 PDF cũ trong cùng 1 commit. · Lý do: parts 11–12 bản chất là nội dung giảng viên; 1 bảng map diệt lỗi 4-cách-đếm; pilot ch-00/01 trước khi fan-out.

## [2026-07-26] website | job/CV refresh on huylvu.github.io

- Homepage + JSON-LD now say Research Assistant, Smart Green Transformation Center, VinUniversity (contract 15 Jun 2026 - 15 Jun 2027); DEPOCEN moved to past experience.
- Public contact switched to huymaeco@gmail.com; CV self-hosted at /docs/cv/CV_HuyLeVu.pdf instead of the Google Drive link.
- CV rebuilt from cv_hatran/ver2/CV_HuyLeVu.tex: added VinUni employment, Working Papers + Work in Progress sections, thesis score corrected to 9.4/10, dropped the "highest thesis score" claim.
- research.json gained a VinUniversity project block (Industry Innovation Index, HCMC EV Shift); Vietnam Earth Monitor linked from Other interest and added to sitemap + build_seo_pages.py.
