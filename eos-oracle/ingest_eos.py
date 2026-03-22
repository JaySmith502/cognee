"""One-time script to ingest EOS books into the knowledge graph."""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
import cognee

EOS_BOOKS_DIR = Path.home() / "Documents" / "3 Resources" / "Books" / "EOS"
DATASET_NAME = "eos_knowledge"


async def main():
    print(f"Looking for books in: {EOS_BOOKS_DIR}")

    if not EOS_BOOKS_DIR.exists():
        print(f"ERROR: Directory not found: {EOS_BOOKS_DIR}")
        return

    pdfs = list(EOS_BOOKS_DIR.glob("*.pdf"))
    print(f"Found {len(pdfs)} PDFs:")
    for p in pdfs:
        print(f"  - {p.name}")

    print(f"\nIngesting into dataset: {DATASET_NAME}")
    for i, pdf in enumerate(pdfs, 1):
        print(f"\n[{i}/{len(pdfs)}] Adding: {pdf.name}")
        await cognee.add(str(pdf), dataset_name=DATASET_NAME)

    print("\nRunning cognify to build knowledge graph...")
    await cognee.cognify(datasets=[DATASET_NAME])

    # Report stats
    from cognee.infrastructure.databases.graph import get_graph_engine
    graph_engine = await get_graph_engine()
    nodes, edges = await graph_engine.get_graph_data()
    print(f"\nDone! Knowledge graph has {len(nodes)} nodes and {len(edges)} edges.")


if __name__ == "__main__":
    asyncio.run(main())
