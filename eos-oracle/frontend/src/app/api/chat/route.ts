import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const response = await fetch("http://localhost:8080/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("[API Route /api/chat] Backend error:", response.status, errorText);
      return NextResponse.json(
        { response: `Backend error: ${errorText}`, referenced_nodes: [], traversal_stats: { hops: 0, nodes: 0, edges: 0 } },
        { status: 200 }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error: any) {
    console.error("[API Route /api/chat] Error:", error.message);
    return NextResponse.json(
      { response: `Proxy error: ${error.message}`, referenced_nodes: [], traversal_stats: { hops: 0, nodes: 0, edges: 0 } },
      { status: 200 }
    );
  }
}
