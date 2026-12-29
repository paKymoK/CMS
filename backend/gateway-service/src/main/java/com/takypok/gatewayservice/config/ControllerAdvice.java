package com.takypok.gatewayservice.config;

import static com.takypok.core.util.LogUtil.getExceptionMessageChain;

import com.takypok.core.model.Message;
import com.takypok.core.model.ResultMessage;
import java.io.IOException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
@Slf4j
public class ControllerAdvice {
  // An unreachable or failing service must not look like a bad request: the website serves its
  // saved
  // copy of the content on 5xx only.
  @ExceptionHandler(IOException.class)
  @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
  public ResultMessage<?> handleUnreachableService(IOException ex) {
    return handleValidationExceptions(ex);
  }

  /** The gateway's own errors: no instance registered (503), response timeout (504), no route. */
  @ExceptionHandler(ResponseStatusException.class)
  public ResponseEntity<ResultMessage<?>> handleResponseStatus(ResponseStatusException ex) {
    return ResponseEntity.status(ex.getStatusCode()).body(handleValidationExceptions(ex));
  }

  @ExceptionHandler(Exception.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  public ResultMessage<?> handleValidationExceptions(Exception ex) {
    log.error("Exception: ", ex);
    return ResultMessage.error(
        Message.get(Message.Application.ERROR, getExceptionMessageChain(ex).toString()));
  }
}
