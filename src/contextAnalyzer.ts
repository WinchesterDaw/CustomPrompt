import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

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
                return "Shell Integration is not active in the current terminal. Please ensure Shell Integration is enabled in VS Code settings.";
            }

            // Determine command based on shell type
            // This is a heuristic.
            const terminalName = activeTerminal.name.toLowerCase();
            let historyCommand = "";

            if (terminalName.includes("powershell") || terminalName.includes("pwsh")) {
                // PowerShell
                historyCommand = "Get-History | Select-Object -ExpandProperty CommandLine -Last 20";
            } else if (terminalName.includes("bash") || terminalName.includes("zsh")) {
                // Unix shells
                // 'history' command might not work in non-interactive execution, but let's try.
                // Alternatively, we can try to read the history file, but that's complex.
                // Let's try a simple echo for now to test connectivity, or just 'history'.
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
            
            // Read output with size limit and timeout mechanism (simulated by breaking loop)
            let output = "";
            const stream = execution.read();
            
            // We use a simple counter to prevent infinite loops if stream doesn't close
            let chunks = 0;
            const maxChunks = 100; 

            for await (const data of stream) {
                output += data;
                chunks++;
                // Limit size to ~5KB to prevent token overflow
                if (output.length > 5000 || chunks > maxChunks) {
                    output += "\n... (History truncated)";
                    break;
                }
            }

            return output.trim() || "No history output captured.";

        } catch (e) {
            console.error("Error fetching terminal history:", e);
            return `(Unable to fetch history: ${e})`;
        }
    }
}
