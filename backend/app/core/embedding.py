"""The same pinned multilingual E5 graph and pooling for every embedding."""

from threading import Lock

import numpy as np

MODEL = "intfloat/multilingual-e5-small"
REVISION = "614241f622f53c4eeff9890bdc4f31cfecc418b3"
GRAPH = "onnx/model_qint8_avx512_vnni.onnx"
DIM = 384


class EmbeddingEngine:
    fingerprint = f"{MODEL}@{REVISION}/{GRAPH}:mean-l2-e5-v1"

    def __init__(self):
        import onnxruntime as ort
        from huggingface_hub import hf_hub_download
        from sentencepiece import SentencePieceProcessor

        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 1
        opts.inter_op_num_threads = 1
        opts.enable_cpu_mem_arena = False
        self.session = ort.InferenceSession(
            hf_hub_download(MODEL, GRAPH, revision=REVISION),
            sess_options=opts,
            providers=["CPUExecutionProvider"],
        )
        self.inputs = {i.name for i in self.session.get_inputs()}
        self.tokenizer = SentencePieceProcessor(
            model_file=hf_hub_download(MODEL, "sentencepiece.bpe.model", revision=REVISION)
        )
        self.lock = Lock()

    def _ids(self, text):
        # multilingual E5 uses XLM-R IDs. Its vocabulary adds a padding slot,
        # maps unknowns to 3, and surrounds each sequence with BOS and EOS.
        return [0, *(i + 1 if i else 3 for i in self.tokenizer.encode(text)), 2]

    def fits(self, text, prefix="passage"):
        return len(self._ids(f"{prefix}: {text}")) <= 512

    def _embed(self, text, prefix):
        ids = np.array([self._ids(f"{prefix}: {text.strip()}")], dtype=np.int64)
        if ids.shape[1] > 512:
            raise ValueError("Text exceeds the embedding token limit")
        # Single unpadded sequences avoid batch-dependent dynamic quantization.
        values = {
            "input_ids": ids,
            "attention_mask": np.ones_like(ids),
            "token_type_ids": np.zeros_like(ids),
        }
        with self.lock:
            states = self.session.run(None, {k: values[k] for k in self.inputs})[0]
        vec = states[0].mean(axis=0)
        norm = np.linalg.norm(vec)
        if vec.shape != (DIM,) or not np.isfinite(norm) or norm <= 0:
            raise RuntimeError("Invalid embedding")
        return (vec / norm).astype(np.float32)

    def embed_query(self, query):
        return self._embed(query, "query")

    def embed_passages(self, texts):
        return np.stack([self._embed(t, "passage") for t in texts])
