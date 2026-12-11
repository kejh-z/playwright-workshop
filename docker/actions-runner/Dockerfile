FROM ghcr.io/actions/actions-runner:latest

USER root
COPY --chmod=755 start-runner.sh /usr/local/bin/start-toolshop-runner
RUN sed -i 's/\r$//' /usr/local/bin/start-toolshop-runner

USER runner
WORKDIR /home/runner
ENTRYPOINT ["/usr/local/bin/start-toolshop-runner"]
