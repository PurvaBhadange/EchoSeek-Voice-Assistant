# EchoSeek bilingual sample library

The default [JSON collection](demo.json) contains 46 topics with one English and one Hindi passage each. Every record has an example question, a publisher and an HTTPS link to the supporting reference. These are original summaries. The Hindi versions are written for this library and do not represent translations published by the cited organizations.

| Passage IDs | Topics |
| --- | --- |
| p101–p110 | Retrieval, embeddings, speech, Goa, Sarvam and model evaluation |
| p111–p119 | Sarvam, Whisper, microphone access and browser speech |
| p120–p125 | Chunking, FAISS, similarity, Transformers and structured output |
| p126–p134 | Goa and India, including the 2011 census count |
| p135–p139 | UNESCO sites in India |
| p140–p145 | ISRO, lunar and planetary missions, satellite navigation |
| p146 | Machine learning and spam classification |

## Reading a result

The English passage uses the base ID and the Hindi passage adds `-hi`. Only passage text is embedded. Example questions, titles and URLs are metadata. Ranking is multilingual, so a paraphrase may return a different language. In the web app, expand **Sources** and choose **Open source** to check the publication.

The reference date matters. The Goa population entry reports census counts from 2011 and 2001, not a current estimate. The leadership entry records the co-founders identified in [Sarvam’s company profile](https://www.sarvam.ai/about-us). The profile does not assign the CEO title. Retrieving that entry for a CEO question tests the citation for this limitation. It does not establish who holds that role.

## Maintaining the collection

Keep existing IDs stable. Add both languages, verify the linked publication, date historical figures, and keep each text short enough for one default chunk. Review changed primary pages before updating time-sensitive statements. Restart the server to rebuild the public index. The separate MSMARCO-XI importer does not change these files.

From the project root, run `python scripts/evaluate_retrieval.py` for regression queries and `python scripts/evaluate_retrieval.py --examples` for the per-passage questions. These are development checks. They measure passage retrieval on this small collection and cannot predict open-domain accuracy. Test new wording and unanswerable questions on your target library before deployment.
