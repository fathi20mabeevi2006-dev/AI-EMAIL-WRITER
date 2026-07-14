/* =========================================================
   AI EMAIL WRITER — script.js
   This file has three jobs:
     1. Keep the small UI details in sync (character counter,
        word counter, copy confirmation).
     2. Build a good prompt from the user's inputs.
     3. Call the OpenAI API and show the result (or an error).
   ========================================================= */

/* ---------------------------------------------------------
   1. GRAB ALL THE ELEMENTS WE NEED ONCE, AT THE TOP
   Doing this up front means we don't have to repeat
   document.getElementById(...) everywhere below.
   --------------------------------------------------------- */
const apiKeyInput = document.getElementById("apiKey");
const purposeInput = document.getElementById("purpose");
const charCountEl = document.getElementById("charCount");
const emailTypeSelect = document.getElementById("emailType");
const toneSelect = document.getElementById("tone");

const generateBtn = document.getElementById("generateBtn");
const generateBtnText = document.getElementById("generateBtnText");
const spinner = document.getElementById("spinner");
const clearBtn = document.getElementById("clearBtn");

const errorBox = document.getElementById("errorBox");

const outputBox = document.getElementById("output");
const wordCountEl = document.getElementById("wordCount");
const copyBtn = document.getElementById("copyBtn");
const copyConfirm = document.getElementById("copyConfirm");

/* ---------------------------------------------------------
   2. CHARACTER COUNTER FOR THE "PURPOSE" TEXTBOX
   Every time the user types, update the "x / 400" label.
   --------------------------------------------------------- */
purposeInput.addEventListener("input", () => {
  charCountEl.textContent = purposeInput.value.length;
});

/* ---------------------------------------------------------
   3. WORD COUNTER FOR THE GENERATED EMAIL
   Splits the text on whitespace and counts the pieces.
   Filter(Boolean) removes empty strings caused by extra spaces.
   --------------------------------------------------------- */
function updateWordCount() {
  const words = outputBox.value.trim().split(/\s+/).filter(Boolean);
  wordCountEl.textContent = `${words.length} word${words.length === 1 ? "" : "s"}`;
}

/* ---------------------------------------------------------
   4. CLEAR BUTTON
   Resets every field back to its starting state.
   --------------------------------------------------------- */
clearBtn.addEventListener("click", () => {
  purposeInput.value = "";
  charCountEl.textContent = "0";
  emailTypeSelect.selectedIndex = 0;
  toneSelect.selectedIndex = 0;
  outputBox.value = "";
  updateWordCount();
  hideError();
});

/* ---------------------------------------------------------
   5. COPY BUTTON
   Uses the Clipboard API to copy the generated email,
   then briefly shows a "Copied!" confirmation message.
   --------------------------------------------------------- */
copyBtn.addEventListener("click", async () => {
  if (!outputBox.value.trim()) return; // nothing to copy yet

  try {
    await navigator.clipboard.writeText(outputBox.value);
    copyConfirm.classList.remove("hidden");
    setTimeout(() => copyConfirm.classList.add("hidden"), 1800);
  } catch (err) {
    // Clipboard access can fail in some browsers/contexts —
    // fall back to manually selecting the text so the user
    // can still copy it with Ctrl+C / Cmd+C.
    outputBox.select();
    showError("Couldn't auto-copy. The text has been selected — press Ctrl+C (Cmd+C on Mac) to copy.");
  }
});

/* ---------------------------------------------------------
   6. ERROR MESSAGE HELPERS
   --------------------------------------------------------- */
function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove("hidden");
}

function hideError() {
  errorBox.classList.add("hidden");
  errorBox.textContent = "";
}

/* ---------------------------------------------------------
   7. LOADING STATE HELPERS
   Disables the button and swaps the label/spinner while
   we wait for the AI to respond, so the user can't click
   "Generate" multiple times in a row.
   --------------------------------------------------------- */
function setLoading(isLoading) {
  generateBtn.disabled = isLoading;
  spinner.classList.toggle("hidden", !isLoading);
  generateBtnText.textContent = isLoading ? "Writing..." : "Generate Email";
}

/* ---------------------------------------------------------
   8. BUILD THE PROMPT
   Turns the dropdown + textbox values into clear instructions
   for the AI model. Good prompts = good emails.
   --------------------------------------------------------- */
function buildPrompt(purpose, emailType, tone) {
  return `Write a complete, ready-to-send email.

Email type: ${emailType}
Tone: ${tone}
What the email needs to say: ${purpose}

Rules:
- Include a short subject line at the top, formatted as "Subject: ..."
- Include a greeting, a clear body, and a sign-off.
- Keep it well-organized and appropriately concise for the email type.
- Do not include any explanation before or after the email — output only the email itself.`;
}

/* ---------------------------------------------------------
   9. CALL THE OPENAI API
   Sends the prompt to the Chat Completions endpoint and
   returns the generated text.

   NOTE: Calling OpenAI directly from browser JavaScript like
   this exposes your API key to anyone who inspects the page.
   That's fine for a local learning project, but for a real
   deployed app you should call OpenAI from a small backend
   server instead, and keep the key there.
   --------------------------------------------------------- */
async function generateEmailWithOpenAI(apiKey, prompt) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: "You are a helpful assistant that writes clear, well-formatted emails.",
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.7,
    }),
  });

  // If OpenAI returns an error status (bad key, no credit, etc.),
  // read the error message it sends back and throw it so the
  // catch block below can show it to the user.
  if (!response.ok) {
    let message = `Request failed (status ${response.status}).`;
    try {
      const errorData = await response.json();
      if (errorData?.error?.message) {
        message = errorData.error.message;
      }
    } catch (_) {
      // response body wasn't JSON — keep the default message
    }
    throw new Error(message);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || "";
}

/* ---------------------------------------------------------
   10. GENERATE BUTTON — TIES EVERYTHING TOGETHER
   --------------------------------------------------------- */
generateBtn.addEventListener("click", async () => {
  hideError();

  const apiKey = apiKeyInput.value.trim();
  const purpose = purposeInput.value.trim();
  const emailType = emailTypeSelect.value;
  const tone = toneSelect.value;

  // --- Basic validation before spending an API call ---
  if (!apiKey) {
    showError("Please enter your OpenAI API key first.");
    return;
  }
  if (!purpose) {
    showError("Please describe what the email should be about.");
    return;
  }

  const prompt = buildPrompt(purpose, emailType, tone);

  setLoading(true);
  outputBox.value = "";
  updateWordCount();

  try {
    const emailText = await generateEmailWithOpenAI(apiKey, prompt);
    outputBox.value = emailText;
    updateWordCount();
  } catch (err) {
    // Handle a few common, predictable error cases with
    // friendlier messages, and fall back to the raw message
    // for anything unexpected.
    if (err.message.toLowerCase().includes("incorrect api key")) {
      showError("That API key looks invalid. Double-check it and try again.");
    } else if (err.message.toLowerCase().includes("quota")) {
      showError("Your OpenAI account has no remaining quota/credits.");
    } else if (!navigator.onLine) {
      showError("You appear to be offline. Check your internet connection.");
    } else {
      showError(`Something went wrong: ${err.message}`);
    }
  } finally {
    setLoading(false);
  }
});