import * as React from "react";
import styles from "./ChatBox.module.scss";
import * as strings from "ChatBotAppApplicationCustomizerStrings";
import key from '../../locked'; 
interface IChatBoxProps {
  user: {
    loginName: string;
    displayName: string;
  };
}

interface IMessage {
  sender: "user" | "bot";
  content: string;
  timestamp: string;
}

interface State {
  isChatActive: boolean;
  inputText: string;
  messages: IMessage[];
  NoInputWarning: boolean;
  isFullScreen: boolean; 

}

class ChatBox extends React.Component<IChatBoxProps, State> {
  private chatsEndRef = React.createRef<HTMLDivElement>();
  private inputRef = React.createRef<HTMLInputElement>();
  private userImage = `/_layouts/15/userphoto.aspx?size=S&accountname=${this.props.user.loginName}`;

  constructor(props: IChatBoxProps) {
    super(props);
    this.state = {
      isChatActive: false,
      inputText: "",
      messages: [],
      NoInputWarning: false,
      isFullScreen: false, 
    };
  }

  componentDidUpdate(_: IChatBoxProps, prevState: State): void {
    const { isChatActive, messages } = this.state;
  
    if (isChatActive && !prevState.isChatActive && this.inputRef.current) { 
      this.inputRef.current.focus();
    }
    if (prevState.messages.length !== messages.length) {
      this.scrollToBottom();
    }
  }

  getFormattedTimestamp(): string {
    return new Date().toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  scrollToBottom = (): void => {
    this.chatsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  handleChatToggle = (): void => {
    this.setState((prev) => {
      const toggled = !prev.isChatActive;
      return { isChatActive: toggled, NoInputWarning: false };
    }, () => {
      if (this.state.isChatActive && this.state.messages.length === 0) {
        this.addBotMessage(`Hello ${this.props.user.displayName}, how can I help you?`);
      }
    });
  };

  handleClose = (): void => {
    this.setState({ isChatActive: false, NoInputWarning: false });
  };

  handleMaximize = (): void => {
    this.setState((prev) => ({ isFullScreen: !prev.isFullScreen }));
  };

  handleInputChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    this.setState({ inputText: e.target.value, NoInputWarning: false });
  };

  handleMsgSend = async (): Promise<void> => {
    const text = this.state.inputText.trim();
    if (!text) {
      this.setState({ NoInputWarning: true });
      return;
    }

    this.addMessage("user", text);
    this.setState({ inputText: "" });
    await this.generateBotResponse(text);
  };

  addMessage(sender: "user" | "bot", content: string): void {
    const timestamp = this.getFormattedTimestamp();
    this.setState((prev) => ({
      messages: [...prev.messages, { sender, content, timestamp }],
    }));
  }

  addBotMessage(content: string): void {
    this.addMessage("bot", content);
  }

  parseText(text: string): string {
    return text
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")
      .replace(/\n/g, "<br />");
  }

  async generateBotResponse(userInput: string): Promise<void> {
    const timestamp = this.getFormattedTimestamp();
    const thinkingMessage: IMessage = {
      sender: "bot",
      content: "Thinking...",
      timestamp,
    };

    this.setState((prev) => ({
      messages: [...prev.messages, thinkingMessage],
    }));

    const chatHistory = [
      ...this.state.messages.map((msg) => ({
        role: msg.sender === "user" ? "user" : "model",
        parts: [{ text: msg.content }],
      })),
      {
        role: "user",
        parts: [{ text: userInput }],
      },
    ];

    for (const apiKey of key.gemini) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: chatHistory }),
          }
        );

        if (response.status === 429) {
          console.warn("Quota exhausted for key:", apiKey);
          continue;
        }

        if (!response.ok) {
          const err = await response.json();
          throw new Error(err?.error?.message || "Unknown API error");
        }

        const data = await response.json();
        const finalText =
          data?.candidates?.[0]?.content?.parts?.[0]?.text || "I couldn't understand that.";

        this.replaceThinkingWithBotResponse(finalText, timestamp);
        return;

      } catch (error) {
        console.error("API error with key:", apiKey, error);
      }
    }

    this.replaceThinkingWithBotResponse(
      "All API keys are exhausted. Please try again later.",
      timestamp
    );
  }

  replaceThinkingWithBotResponse(content: string, timestamp: string): void {
    this.setState((prev) => {
      const updated = [...prev.messages];
      updated.pop(); // Remove "Thinking..." message
      updated.push({ sender: "bot", content, timestamp });
      return { messages: updated };
    });
  }

  render(): JSX.Element {
    const { isChatActive, messages, inputText, NoInputWarning, isFullScreen } = this.state;

    return (
      <>
        <div className={styles.chatButton} onClick={this.handleChatToggle}>
          {strings.buttons.chathere}
        </div>

        {isChatActive && (
          <div className={`${styles.chatBox} ${isFullScreen ? styles.fullScreen : styles.minimized}`}>
            <div className={styles.header}>
              <div className={styles.title}>{strings.Assistant}</div>
              <div>
                <img
                  src={isFullScreen
                    ? "https://cdn-icons-png.flaticon.com/512/318/318141.png"
                    : "https://cdn-icons-png.flaticon.com/512/3889/3889434.png"}
                  alt=""
                  className={styles.maximizeBtn}
                  onClick={this.handleMaximize}
                />
                <img
                  src="https://cdn-icons-png.flaticon.com/512/2976/2976286.png"
                  alt=""
                  className={styles.close}
                  onClick={this.handleClose}
                />
              </div>
            </div>

            <div className={styles.chatsContainer}>
              {messages.map((msg, index) => (
                <div
                  key={index}
                  className={`${styles.chatMessage} ${msg.sender === "user" ? styles.userMessage : styles.botMessage}`}
                >
                  <div className={styles.profilePic}>
                    <img
                      src={
                        msg.sender === "user"
                          ? this.userImage
                          : "https://cdn-icons-png.flaticon.com/512/18355/18355220.png"
                      }
                      alt={msg.sender}
                    />
                  </div>
                  <div className={styles.bubble}>
                    <p dangerouslySetInnerHTML={{ __html: this.parseText(msg.content) }} />
                    <span className={styles.timestamp}>{msg.timestamp}</span>
                  </div>
                </div>
              ))}
              <div ref={this.chatsEndRef}></div>
              {NoInputWarning && <p className={styles.NoInputWarn}>{strings.enterSomething}</p>}
            </div>

            <div className={styles.inputRow}>
              <input
                type="text"
                value={inputText}
                ref={this.inputRef}
                onChange={this.handleInputChange}
                onKeyPress={(e) => e.key === "Enter" && this.handleMsgSend()}
                onKeyDown={(e) => e.key === "Escape" && this.handleClose()}
                placeholder={strings.startTyping}
              />
              <button onClick={this.handleMsgSend}>{strings.buttons.send}</button>
            </div>
          </div>
        )}
      </>
    );
  }
}

export default ChatBox;
