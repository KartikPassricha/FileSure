# FileSure — User Prompts Log

All prompts sent during the FileSure build session, preserved verbatim in chronological order.

---

## Prompt 1 — Project Foundation (`2027-01-01 17:01:15 +05:30`)

> I want to start building the FileSure project using the `filings.json` file I've provided.
>
> First, go through the existing project files and understand the dataset before making any changes. Set up the project using React, TypeScript and Vite if it isn't already configured.
>
> I want the website to look like a professional financial intelligence platform, not a typical college dashboard. Keep the design clean, modern and minimal, with a navy, white and subtle teal colour palette.
>
> Set up the basic folder structure, global styling, navigation and main application layout. Keep the code organized so we can add the financial charts, company timeline and data-quality analysis separately.
>
> For now, just get the foundation ready. Don't build everything at once. Make sure the application runs properly before moving ahead.

---

## Prompt 2 — Project Foundation (Resent after adding `filings.json`) (`2027-01-01 17:02:57 +05:30`)

> I want to start building the FileSure project using the `filings.json` file I've provided.
>
> First, go through the existing project files and understand the dataset before making any changes. Set up the project using React, TypeScript and Vite if it isn't already configured.
>
> I want the website to look like a professional financial intelligence platform, not a typical college dashboard. Keep the design clean, modern and minimal, with a navy, white and subtle teal colour palette.
>
> Set up the basic folder structure, global styling, navigation and main application layout. Keep the code organized so we can add the financial charts, company timeline and data-quality analysis separately.
>
> For now, just get the foundation ready. Don't build everything at once. Make sure the application runs properly before moving ahead.

---

## Prompt 3 — Data Processing Pipeline (`2027-01-01 17:08:26 +05:30`)

> Now let's work on the data processing part. Go through the complete `filings.json` file and build a proper system to clean, organize and process the records before displaying them.
>
> Pay attention to duplicate filings, inconsistent date formats, different financial units (rupees, lakhs and crores), revised financial statements and missing information.
>
> Convert all financial figures into INR so that comparisons are accurate. Where revised accounts exist, use the revised figures while keeping the original records accessible.
>
> Also check unusual situations, such as loan repayments appearing before loan registration. Don't silently remove or correct such records. Flag them so we can explain them later.
>
> Keep the original data untouched and create separate reusable functions for normalization and validation.
>
> Once done, test the processing logic against the actual dataset and show me what issues you identified and how you handled each one. Don't start building the dashboard yet.

---

## Prompt 4 — Financial Analysis Logic (`2027-01-01 17:11:46 +05:30`)

> Now let's work on the financial analysis. Using the cleaned data, build the logic to calculate the company's financial performance across all available financial years.
>
> I want to track revenue, profit or loss, profit margins and year-on-year revenue growth. Make sure all calculations use the normalized INR values and handle negative profits and missing financial years correctly.
>
> Also identify important changes in the company's performance, such as when it moved from losses to profits, experienced revenue growth or faced a decline in profitability.
>
> Generate short business insights from these calculations so that someone without a financial background can understand what happened to the company.
>
> Keep the calculations separate from the UI, and make sure every insight is based on actual filing data. Don't make up reasons behind financial changes.
>
> Test the calculations with the supplied JSON and show me the results before moving to the next stage.

---

## Prompt 5 — Main Company Overview Page (`2027-01-01 17:14:14 +05:30`)

> Now let's start building the main company overview page using the data processing and financial logic we've already created.
>
> I want the first screen to give visitors a quick understanding of Tarangini Packaging Private Limited without having to explore the entire website.
>
> Include the company name, incorporation date, registered capital, total filings and latest available financial year. Add a short executive summary explaining the company's overall journey, including its growth, profitability and important developments.
>
> Show the most useful financial highlights, such as latest revenue, profit, profit margin and revenue growth.
>
> Keep the layout clean and professional, with good typography, balanced spacing and a clear visual hierarchy. Make it feel like a real financial intelligence product rather than a collection of dashboard cards.
>
> Use the actual processed data for everything. Add a clear way to navigate to the other sections we'll build later.
>
> Focus on making the first impression really good, and ensure the page works properly on both desktop and mobile.

---

## Prompt 6 — Company Timeline Section (`2027-01-01 17:16:31 +05:30`)

> Now let's build the company timeline section. I want users to see how Tarangini Packaging Private Limited has evolved since its incorporation.
>
> Create a chronological timeline covering all important events, including incorporation, annual returns, financial statements, director changes, share allotments, loan registrations and repayments.
>
> Group the events by year and make each entry expandable so users can view its filing date, filing ID and additional details.
>
> Make the timeline easy to follow and visually appealing without making it too complicated.
>
> Pay attention to the filing dates and their different formats. Don't silently discard unusual records or duplicate filings. Handle them using the data-cleaning logic we already implemented.
>
> Add short explanations wherever an event helps tell the company's story, but don't assume anything that isn't supported by the records.
>
> Make sure the timeline is easy to navigate on both desktop and mobile.

---

## Prompt 7 — Data Quality Audit Section (`2027-01-01 17:18:20 +05:30`)

> Now let's build the data quality section. I want this to highlight the unusual things we found in the company's filings instead of just showing clean financial numbers.
>
> Include issues like duplicate records, inconsistent dates, different financial units, revised accounts, missing financial years and unusual loan chronology.
>
> For each issue, show what happened, which filing is affected, how serious it is and how our application handled it.
>
> Make the explanations simple enough for a business owner to understand. Also distinguish between issues that were automatically handled and those that still need manual verification.
>
> I'd like this section to feel like a proper financial data audit, with expandable details so users can understand the reasoning behind each flag.
>
> Use the anomaly detection logic we already implemented. Don't hardcode warnings or create issues that aren't actually present in the dataset.
>
> Keep the presentation consistent with the rest of the website and make sure it works well on mobile.

---

## Prompt 8 — Corporate Information Section (`2027-01-01 17:20:12 +05:30`)

> Now let's work on the corporate information section.
>
> I want to show how the company's ownership-related records and management have changed over time.
>
> Include the initial directors, subsequent director appointments and departures, shareholder count changes, share allotments and loan-related activities.
>
> Present the information in a clean way so users can quickly understand who joined, who left and what major corporate changes took place.
>
> Also show the capital raised through share allotment and the company's borrowing and repayment records.
>
> Use the actual information available in the JSON. Don't invent shareholder names, ownership percentages or director details that aren't provided.
>
> Where the filing chronology looks unusual, show a warning instead of making assumptions.
>
> Keep this section visually consistent with the existing overview, financial charts and timeline. Make sure it works properly on mobile too.

---

## Prompt 9 — Full Site Polish (`2027-01-01 17:22:00 +05:30`)

> Now let's polish the entire website. Go through every section we've built and make sure everything feels consistent and professional.
>
> I want the final product to look like a real financial intelligence platform, with clean typography, proper spacing, balanced layouts and a consistent colour scheme.
>
> Pay special attention to the mobile experience. Make sure charts, timelines, navigation, tables and other elements work properly on smaller screens without awkward overflow.
>
> Add subtle hover effects, smooth transitions and useful interactions wherever they make sense. Also improve loading states, empty states and error messages so users aren't left with blank sections when something goes wrong.
>
> Remove unnecessary elements, repeated information and anything that makes the interface feel cluttered.
>
> Don't change working financial calculations or data-processing logic just to improve the appearance.
>
> Go through the website as if you're using it for the first time and fix anything that feels confusing, inconsistent or unfinished. I want the experience to feel polished and ready for a real customer.
