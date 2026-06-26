import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini on the server side
const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// Endpoint for Drought analysis and reporting
app.post("/api/analyze-drought", async (req, res) => {
  try {
    const { region, vciStats, customQuestion, contextYear, method, hasCustomRegion, customCoordinates } = req.body;

    if (!ai) {
      return res.status(500).json({
        error: "Gemini API key is not configured. Please add GEMINI_API_KEY in the Settings > Secrets panel.",
      });
    }

    const statsText = Object.entries(vciStats || {})
      .map(([key, val]: [string, any]) => `- ${key}: ${val.percentage}% (${val.areaSqKm} sq. km)`)
      .join("\n");

    const studyAreaText = hasCustomRegion && customCoordinates 
      ? `Custom Region at coordinates [Lat: ${customCoordinates.lat}, Lng: ${customCoordinates.lng}, Radius: ${customCoordinates.radius}km]`
      : region;

    const prompt = `
You are an expert Environmental Scientist, Climate Analyst, and Drought Assessment Officer specializing in Satellite Remote Sensing.
You are evaluating a drought monitoring project using the Vegetation Condition Index (VCI) derived from multi-temporal satellite data (such as MODIS NDVI, Landsat, or Sentinel-2).

Study Region: ${studyAreaText}
Reference Assessment Year/Season: ${contextYear}
Workflow Context: ${method === "gee" ? "Google Earth Engine (GEE) cloud reduction" : "QGIS-based manual raster calculation"}

Classified Drought Severity Statistics (VCI-based):
${statsText}

${customQuestion ? `The user has a specific analytical question or request: "${customQuestion}"` : "Please generate a complete, professional, and detailed Drought Severity Assessment & Ecological Mitigation Report."}

In your response, please ensure you address:
1. **Executive Summary & Drought Characterization**: Interpret what these specific VCI proportions mean for the study region's agricultural and hydrological health. Synthesize whether the drought is extreme, moderate, mild, or negligible overall.
2. **Regional Environmental & Socioeconomic Implications**: Detail the potential real-world impact on food security, crop yield, groundwater recharge, local farmers, and livestock specifically tailored to ${region}.
3. **Strategic Mitigation Plan**: Propose specific regional mitigation policies and on-the-ground interventions (e.g., rainwater harvesting, moisture conservation, transition to drought-resistant cultivars, micro-irrigation, contingency reserves).
4. **Technical GIS/Remote Sensing Optimization**: Provide advice on improving this monitoring framework (e.g., integrating CHIRPS rainfall correlation, Standardized Precipitation Index (SPI), soil moisture indexes, or smoothing filters like Savitzky-Golay for noise reduction).

Format your response in a highly readable, elegant, and scientific Markdown format with proper headings, bullet points, and emphasis. Maintain an objective, scientific, and helpful tone. Do not mention API keys or backend logistics.
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
    });

    res.json({ text: response.text });
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    res.status(500).json({ error: error?.message || "Internal server error occurred while invoking Gemini API." });
  }
});

// Vite integration
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
