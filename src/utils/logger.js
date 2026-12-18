class Logger {
    constructor(outputChannel = null) {
        this.outputChannel = outputChannel;
        this.subsystemColors = {
            main: "\x1b[34m",
            model: "\x1b[36m",
            retriever: "\x1b[32m",
            agent: "\x1b[35m",
            reset: "\x1b[0m"
        };
    }

    setOutputChannel(outputChannel) {
        this.outputChannel = outputChannel;
    }

    log(level, functionName, message) {
        const formattedMessage = `[${new Date().toISOString()}] [${level}] [${functionName.toUpperCase()}] ${message}`;
        if (this.outputChannel && typeof this.outputChannel.appendLine === "function") {
            this.outputChannel.appendLine(formattedMessage);
        } else {
            const color = this.subsystemColors[functionName] || this.subsystemColors.reset;
            console.log(color + formattedMessage + this.subsystemColors.reset);
        }
    }

    info(subsystemName, message) { this.log("INFO", subsystemName, message); }
    warn(subsystemName, message) { this.log("WARN", subsystemName, message); }
    error(subsystemName, message) { this.log("ERROR", subsystemName, message); }
    success(subsystemName, message) { this.log("SUCCESS", subsystemName, message); }
    debug(subsystemName, message) { this.log("DEBUG", subsystemName, message); }
}

const logger = new Logger();
module.exports = { Logger, logger };