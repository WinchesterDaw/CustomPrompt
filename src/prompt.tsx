import {
    PromptElement,
    PromptSizing,
    SystemMessage,
    UserMessage,
    BasePromptElementProps,
} from '@vscode/prompt-tsx';

export interface CustomPromptProps extends BasePromptElementProps {
    userQuery: string;
    customInstruction: string;
}

export class CustomPrompt extends PromptElement<CustomPromptProps, void> {
    render(state: void, sizing: PromptSizing) {
        return (
            <>
                <UserMessage>
                    {this.props.customInstruction}
                </UserMessage>
                <UserMessage>
                    {this.props.userQuery}
                </UserMessage>
            </>
        );
    }
}
