import React from 'react';

interface SchemaGuideViewProps {
  onBackToWorkspace: () => void;
}

export function SchemaGuideView({ onBackToWorkspace }: SchemaGuideViewProps) {
  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Spreadsheet Schema &amp; Enrichment Rules
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              How GameSheet Enricher resolves missing credits while keeping existing data safe.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            Back to Workspace
          </button>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Column</th>
                <th className="py-2.5 px-4">Role During Enrichment</th>
                <th className="py-2.5 px-4">Export Behavior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">Name</td>
                <td className="py-2.5 px-4">Primary game title query</td>
                <td className="py-2.5 px-4">Preserved unchanged</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">Developer(s)</td>
                <td className="py-2.5 px-4">Scraped only when blank</td>
                <td className="py-2.5 px-4">Updated only upon Accept or Edit</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">Publisher(s)</td>
                <td className="py-2.5 px-4">Scraped only when blank, matched to Platform(s)</td>
                <td className="py-2.5 px-4">Updated only upon Accept or Edit</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">Platform(s)</td>
                <td className="py-2.5 px-4">Disambiguates console ports and regional publishers</td>
                <td className="py-2.5 px-4">Preserved unchanged</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">Store</td>
                <td className="py-2.5 px-4">Optional storefront hint (e.g., Steam, eShop)</td>
                <td className="py-2.5 px-4">Preserved unchanged</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">Score</td>
                <td className="py-2.5 px-4">Ignored by scraper</td>
                <td className="py-2.5 px-4">Preserved unchanged</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">Finished</td>
                <td className="py-2.5 px-4">Ignored by scraper</td>
                <td className="py-2.5 px-4">Preserved unchanged</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              1. Wikipedia Infobox Scraper
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              Searches English Wikipedia for the game article, parses the structured
              Infobox HTML, strips citation brackets, and checks for platform-tagged
              developer or publisher entries.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              2. Steam Storefront Scraper
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              Queries Steam Storefront search and app metadata for PC, Steam, and
              Windows entries to verify canonical studio and publisher names.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              3. Live Web Search Fallback
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              When Wikipedia or Steam lacks a field or a console port differs from the
              PC release, live web search resolves the exact platform credits with
              source links.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
