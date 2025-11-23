import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export class ContextAnalyzer {
    
    public async getProjectConfig(): Promise<string> {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) {
            return "No workspace opened.";
        }

        const rootPath = workspaceFolders[0].uri.fsPath;
        const packageJsonPath = path.join(rootPath, 'package.json');

        if (fs.existsSync(packageJsonPath)) {
            try {
                const content = fs.readFileSync(packageJsonPath, 'utf-8');
                const json = JSON.parse(content);
                // Only keep relevant fields to save tokens
                const simplified = {
                    name: json.name,
                    dependencies: json.dependencies,
                    devDependencies: json.devDependencies,
                    scripts: json.scripts
                };
                return JSON.stringify(simplified, null, 2);
            } catch (e) {
                return `Error reading package.json: ${e}`;
            }
        }
        
        return "No package.json found.";
    }

    public async getTerminalHistory(): Promise<string> {
        const activeTerminal = vscode.window.activeTerminal;
        if (!activeTerminal) {
            return "No active terminal.";
        }

        try {
            // Check for Shell Integration
            const shellIntegration = (activeTerminal as any).shellIntegration;
            if (!shellIntegration) {
                return "Shell Integration is not active in the current terminal. Please ensure Shell Integration is enabled in VS Code settings and the terminal has finished initializing.";
            }

            // Determine command based on shell type
            const terminalName = activeTerminal.name.toLowerCase();
            let historyCommand = "";
            let tempFile = "";
            let doneFile = ""; // Signal file
            let useTempFile = false;

            if (terminalName.includes("powershell") || terminalName.includes("pwsh")) {
                // PowerShell: Use temp file to ensure capture
                const timestamp = Date.now();
                tempFile = path.join(os.tmpdir(), `vscode_prompt_hist_${timestamp}.txt`);
                doneFile = path.join(os.tmpdir(), `vscode_prompt_done_${timestamp}.txt`);
                
                // Use 'Out-File' with 'UTF8' encoding. 
                // Create a done file when finished.
                historyCommand = `Get-History | Select-Object -ExpandProperty CommandLine -Last 20 | Out-File -FilePath '${tempFile}' -Encoding UTF8; "DONE" | Out-File -FilePath '${doneFile}' -Encoding UTF8`;
                useTempFile = true;
            } else if (terminalName.includes("bash") || terminalName.includes("zsh")) {
                // Unix shells
                historyCommand = "history 20"; 
            } else if (terminalName.includes("cmd")) {
                // CMD
                historyCommand = "doskey /history";
            } else {
                // Default fallback
                return `Unknown shell type (${activeTerminal.name}). Cannot fetch history automatically.`;
            }

            // Execute the command
            const execution = shellIntegration.executeCommand(historyCommand);
            
            let output = "";

            if (useTempFile) {
                // Polling for doneFile
                let attempts = 0;
                const maxAttempts = 20; // 20 * 250ms = 5 seconds
                while (attempts < maxAttempts) {
                    if (fs.existsSync(doneFile)) {
                        break;
                    }
                    await new Promise(resolve => setTimeout(resolve, 250));
                    attempts++;
                }

                // Read temp file
                if (fs.existsSync(tempFile)) {
                    try {
                        output = fs.readFileSync(tempFile, 'utf-8');
                        // Remove BOM if present (0xFEFF)
                        if (output.charCodeAt(0) === 0xFEFF) {
                            output = output.slice(1);
                        }
                    } catch (err) {
                        console.error(`[CustomPrompt] Error reading temp file: ${err}`);
                        output = `Error reading history file: ${err}`;
                    } finally {
                        try { fs.unlinkSync(tempFile); } catch (e) { /* ignore */ }
                        try { fs.unlinkSync(doneFile); } catch (e) { /* ignore */ }
                    }
                } else {
                    output = "Failed to capture history (temp file missing).";
                    // Cleanup done file if it exists (though it shouldn't if we timed out, but maybe it appeared late)
                    try { if (fs.existsSync(doneFile)) fs.unlinkSync(doneFile); } catch (e) { /* ignore */ }
                }

            } else {
                // Standard stream reading for other shells
                const stream = execution.read();
                let chunks = 0;
                const maxChunks = 100; 

                for await (const data of stream) {
                    output += data;
                    chunks++;
                    if (output.length > 5000 || chunks > maxChunks) {
                        output += "\n... (History truncated)";
                        break;
                    }
                }
            }

            return output.trim() || "No history output captured.";

        } catch (e) {
            console.error("[CustomPrompt] Error fetching terminal history:", e);
            return `(Unable to fetch history: ${e})`;
        }
    }
}
