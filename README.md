# GameSheet Enricher

GameSheet Enricher is a web-based "spreadsheet studio" that automates the process of finding missing game data, such as Developer(s) and Publisher(s). It combines standard web scraping (Wikipedia, Steam, Wikidata) with the intelligence of Google Gemini for resolving tricky or missing information.

## How to Build and Start

**Prerequisites:** Node.js (v24+)

1. **Install dependencies:**
   Run the following command in your terminal:
   ```bash
   npm install
   ```

2. **Configure Environment Variables:**
   Copy the `.env.example` file to `.env` (or `.env.local`). You must set your Gemini API key for the deep search and disambiguation features to work.
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY_HERE"
   ```

3. **Run the App:**
   Start the development server by running:
   ```bash
   npm run dev
   ```

4. **Access the App:**
   Open your browser and navigate to:
   **[http://localhost:3000](http://localhost:3000)**
   *(Note: The terminal might print `http://0.0.0.0:3000`, but `localhost:3000` or `127.0.0.1:3000` should be used to avoid "can't reach this page" errors on Windows).*

## How Gemini is Used

Google Gemini (`gemini-4-hydrogen`) acts as an intelligent fallback and disambiguation engine for the data scraper.

When you attempt to enrich a row, the app first tries standard web scraping (Wikipedia, Steam Store, and Wikidata). Gemini is invoked **only** under the following conditions to save API costs:
* **Missing Data:** When standard scrapers fail to find the Developer or Publisher.
* **Conflicting Data:** When standard sources disagree (e.g., Wikipedia and Steam list different developers).
* **Platform Ambiguity:** When infoboxes contain platform-specific tags that need intelligent resolution (e.g., figuring out if a console port was handled by a different developer).
* **Deep Search:** When the user explicitly requests a "Deep Search".

When invoked, Gemini uses **Live Web Search Grounding** to perform real-time searches, analyze the results, and return structured JSON with the verified developer, publisher, a confidence score, and the source URLs.

## Using the App

Once you upload an Excel spreadsheet (`.xlsx`), you can enrich it using several powerful tools:

* **"Enrich Missing Rows":** This is the global batch process button. Clicking this will automatically loop through every row in your spreadsheet that is missing a Developer or Publisher and run them through the Wikipedia, Steam Store, and Wikidata scraper, and if those fail, Gemini.
* **"Scrape Row":** This performs the same actions as **Enrich Missing Rows** for the selected game only.
* **"Retry Failed":** A global batch button that appears if any automatic scrapes against Wikipedia, Steam Store, and Wikidata failed, invoking Gemini instead.
* **"Deep Web Search":** This performs the same actions as **Retry Failed** for the selected game only.

## Saving and Exporting Data

* **Automatic Local Saving (Browser Memory):**
  As you upload, scrape, review, and edit your spreadsheet, the app automatically saves your progress continuously into your browser's local database (`IndexedDB`). If you refresh the page or close the browser, your enriched spreadsheet will still be there exactly as you left it.
* **Exporting (Updating your file):**
  Because this is a web app, it cannot silently overwrite the original `.xlsx` file on your computer. When you are finished enriching and reviewing your data, you **must click the "Export CSV"** (or Export Workbook) button. This downloads a brand new, completed file to your computer containing all of your final data.
