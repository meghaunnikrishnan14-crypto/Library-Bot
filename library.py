import threading
from pathlib import Path

from flask import Flask, jsonify, render_template, request
from langchain_core.documents import Document
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_ollama import ChatOllama, OllamaEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter

app = Flask(__name__)
_chat_service = None
_service_lock = threading.Lock()


def load_documents(directory: Path) -> list[Document]:
	documents = []
	for path in sorted(directory.glob("*.txt")):
		content = path.read_text(encoding="utf-8").strip()
		if content:
			documents.append(Document(page_content=content, metadata={"source": path.name}))
	return documents


def create_chat_service():
	data_directory = Path(__file__).resolve().parent
	documents = load_documents(data_directory)
	if not documents:
		raise RuntimeError(f"No non-empty .txt documents found in {data_directory}")

	splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=150)
	chunks = splitter.split_documents(documents)

	embeddings = OllamaEmbeddings(model="nomic-embed-text")
	store = InMemoryVectorStore.from_documents(chunks, embedding=embeddings)

	llm = ChatOllama(model="llama3.2", temperature=0)
	prompt = ChatPromptTemplate.from_template(
		"You are a college library assistant. Answer using only the supplied document excerpts.\n"
		"If the excerpts do not contain the answer, say the documents do not provide that information.\n"
		"Do not claim that a book is owned or available, or make claims about circulation, unless the excerpts explicitly verify it.\n\n"
		"Document excerpts:\n{context}\n\nQuestion: {question}"
	)
	chain = prompt | llm | StrOutputParser()
	return store, chain


def get_chat_service():
	global _chat_service
	if _chat_service is None:
		with _service_lock:
			if _chat_service is None:
				_chat_service = create_chat_service()
	return _chat_service


@app.get("/")
def index():
	return render_template("index.html")


@app.post("/api/chat")
def chat():
	payload = request.get_json(silent=True) or {}
	message = payload.get("message")
	if not isinstance(message, str) or not message.strip():
		return jsonify(error="Please enter a message before sending."), 400

	try:
		store, chain = get_chat_service()
		matches = store.similarity_search(message.strip(), k=4)
		context = "\n\n".join(document.page_content for document in matches)
		answer = chain.invoke({"context": context, "question": message.strip()})
		sources = list(dict.fromkeys(document.metadata["source"] for document in matches))
		return jsonify(answer=answer, sources=sources)
	except Exception:
		app.logger.exception("Library assistant request failed")
		return jsonify(
			error="The assistant is unavailable. Check that Ollama is running and both required models are installed."
		), 503


if __name__ == "__main__":
	app.run(host="127.0.0.1", port=5000, debug=True)
